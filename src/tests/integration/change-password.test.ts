import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';

import { DATABASE_URL } from '$app/env/private';

import { db } from '@db';
import { sessionsTable, usersTable } from '@db/schema';
import { hashPassword, verifyPasswordHash } from '@server/auth/password';
import { addUserWithData } from '@server/auth/registration';
import { createSession, generateSessionToken } from '@server/auth/session';

describe('смена пароля', () => {
	const origin = inject('integrationOrigin');
	const currentPassword = 'old-test-password';
	const password = 'new-test-password';
	let userId: number;
	let currentToken: string;
	let otherToken: string;

	beforeAll(() => {
		const url = new URL(DATABASE_URL);
		if (
			!['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname) ||
			url.port !== '5433' ||
			url.pathname !== '/local'
		) {
			throw new Error('Интеграционный тест разрешено запускать только на локальной БД проекта');
		}
	});

	beforeEach(async () => {
		const created = await addUserWithData(
			`vitest-${randomUUID()}@example.com`,
			await hashPassword(currentPassword)
		);
		if (created === null) throw new Error('Не удалось создать тестового пользователя');
		userId = created;
		currentToken = generateSessionToken();
		otherToken = generateSessionToken();
		await createSession(currentToken, userId);
		await createSession(otherToken, userId);
	});

	afterEach(async () => {
		if (userId) await db.delete(usersTable).where(eq(usersTable.id, userId));
	});

	async function change(current: string) {
		return await fetch(`${origin}/api/password`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', cookie: `sq_sid=${currentToken}` },
			body: JSON.stringify({ currentPassword: current, password, confirmPassword: password }),
			redirect: 'manual'
		});
	}

	async function access(token: string) {
		return await fetch(`${origin}/settings`, {
			headers: { cookie: `sq_sid=${token}` },
			redirect: 'manual'
		});
	}

	it('меняет пароль и сохраняет доступ только текущей сессии', async () => {
		expect((await change(currentPassword)).status).toBe(200);
		expect((await access(currentToken)).status).toBe(200);
		expect((await access(otherToken)).status).toBe(303);
		const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
		expect(await verifyPasswordHash(user.passwordHash, password)).toBe(true);
	});

	it('при неверном текущем пароле сохраняет пароль и обе сессии', async () => {
		expect((await change('wrong-test-password')).status).toBe(400);
		expect((await access(currentToken)).status).toBe(200);
		expect((await access(otherToken)).status).toBe(200);
		const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
		expect(await verifyPasswordHash(user.passwordHash, currentPassword)).toBe(true);
		expect(
			await db.select().from(sessionsTable).where(eq(sessionsTable.userId, userId))
		).toHaveLength(2);
	});
});
