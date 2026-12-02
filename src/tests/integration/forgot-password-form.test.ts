import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { chromium, type Browser, type Page } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, inject } from 'vitest';

import { DATABASE_URL } from '$app/env/private';
import { db } from '@db';
import { passwordResetTokens, usersTable } from '@db/schema';
import { PASSWORD_RESET } from '../mock/password-reset';

describe('запрос сброса пароля', () => {
	let browser: Browser;
	let page: Page;
	const origin = inject('integrationOrigin');
	let userId: number | undefined;
	async function getSentEmails(): Promise<{ email: string }[]> {
		const response = await page.request.get(`${origin}/__test/emails`);
		return await response.json();
	}
	const email = `${PASSWORD_RESET.testEmailPrefix}-${randomUUID()}@example.com`;
	const unknownEmail = `${PASSWORD_RESET.testEmailPrefix}-${randomUUID()}@example.com`;

	beforeAll(async () => {
		const databaseUrl = new URL(DATABASE_URL);
		if (
			!['localhost', '127.0.0.1', '::1', '[::1]'].includes(databaseUrl.hostname) ||
			databaseUrl.port !== '5433' ||
			databaseUrl.pathname !== '/local'
		) {
			throw new Error('Интеграционный тест разрешено запускать только на локальной БД проекта');
		}

		const [user] = await db
			.insert(usersTable)
			.values({ email, passwordHash: PASSWORD_RESET.passwordHash })
			.returning();
		userId = user.id;
		browser = await chromium.launch({ headless: true });
	}, 30000);

	afterAll(async () => {
		await browser?.close();
		if (userId !== undefined) await db.delete(usersTable).where(eq(usersTable.id, userId));
	});

	beforeEach(async () => {
		page = await browser.newPage();
		await page.goto(`${origin}/forgot-password`, { waitUntil: 'networkidle' });
	}, 30000);

	afterEach(async () => {
		await page?.close();
	});

	it('показывает сообщение и создаёт токен для существующего пользователя', async () => {
		await page.getByPlaceholder('Email').fill(email);
		await page.getByRole('button', { name: 'Отправить письмо' }).click();
		await page.getByText(PASSWORD_RESET.successMessage).waitFor();

		const tokens = await db
			.select()
			.from(passwordResetTokens)
			.where(eq(passwordResetTokens.userId, userId!));
		expect(await page.getByText(PASSWORD_RESET.successMessage).isVisible()).toBe(true);
		expect(tokens).toHaveLength(1);
		const sentEmails = await getSentEmails();
		expect(sentEmails.filter((message) => message.email === email)).toHaveLength(1);
	});

	it('показывает такое же сообщение для неизвестной почты', async () => {
		const sentCount = (await getSentEmails()).filter(
			(message) => message.email === unknownEmail
		).length;
		await page.getByPlaceholder('Email').fill(unknownEmail);
		await page.getByRole('button', { name: 'Отправить письмо' }).click();
		await page.getByText(PASSWORD_RESET.successMessage).waitFor();

		expect(await page.getByText(PASSWORD_RESET.successMessage).isVisible()).toBe(true);
		expect(
			(await getSentEmails()).filter((message) => message.email === unknownEmail)
		).toHaveLength(sentCount);
	});

	
	

	

	

	
});
