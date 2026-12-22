import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DATABASE_URL } from '$app/env/private';

import { db } from '@db';
import { twitchAccountsTable, usersTable } from '@db/schema';
import { exchangeTwitchCode, validateTwitchToken } from '@server/services/twitch/api';
import { decryptTwitchToken, getOAuthStateCookie } from '@server/services/twitch/crypto';

import { GET } from '../../routes/api/twitch/callback/+server';
import { REGISTRATION } from '../mock/registration';

vi.mock('$app/env/private', async (importOriginal) => ({
	...(await importOriginal<typeof import('$app/env/private')>()),
	TWITCH_ENCRYPTION_KEY: 'a'.repeat(64)
}));
vi.mock('@server/services/twitch/api', async (importOriginal) => ({
	...(await importOriginal<typeof import('@server/services/twitch/api')>()),
	exchangeTwitchCode: vi.fn(),
	validateTwitchToken: vi.fn()
}));

describe('авторизация Twitch', () => {
	const userIds: number[] = [];

	beforeEach(() => {
		vi.resetAllMocks();
		const url = new URL(DATABASE_URL);
		if (
			!['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname) ||
			url.port !== '5433' ||
			url.pathname !== '/local'
		) {
			throw new Error('Интеграционный тест разрешено запускать только на локальной БД проекта');
		}
	});

	afterEach(async () => {
		for (const id of userIds) await db.delete(usersTable).where(eq(usersTable.id, id));
		userIds.length = 0;
	});

	it('отклоняет чужой state и привязывает корректное подключение к владельцу сессии', async () => {
		for (let index = 0; index < 2; index++) {
			const [user] = await db
				.insert(usersTable)
				.values({
					email: `vitest-${randomUUID()}@example.com`,
					passwordHash: REGISTRATION.testPasswordHash
				})
				.returning();
			userIds.push(user.id);
		}
		const expiresAt = new Date('2030-01-01');
		vi.mocked(exchangeTwitchCode).mockResolvedValue({
			accessToken: 'access-secret',
			refreshToken: 'refresh-secret',
			expiresAt
		});
		vi.mocked(validateTwitchToken).mockResolvedValue({ id: '42', name: 'streamer', expiresAt });
		const event = (cookie: string) =>
			({
				locals: { session: { id: 'current-session', userId: userIds[0] } },
				cookies: { get: () => cookie, delete: vi.fn() },
				url: new URL('http://localhost/api/twitch/callback?state=state&code=code')
			}) as unknown as Parameters<typeof GET>[0];

		const invalid = await GET(event(getOAuthStateCookie('state', 'other-session')));
		expect(invalid.status).toBe(400);
		expect(exchangeTwitchCode).not.toHaveBeenCalled();
		expect(
			await db.select().from(twitchAccountsTable).where(eq(twitchAccountsTable.userId, userIds[0]))
		).toEqual([]);
		expect(
			await db.select().from(twitchAccountsTable).where(eq(twitchAccountsTable.userId, userIds[1]))
		).toEqual([]);

		const response = await GET(event(getOAuthStateCookie('state', 'current-session')));
		expect(response.status).toBe(200);
		const [account] = await db
			.select()
			.from(twitchAccountsTable)
			.where(eq(twitchAccountsTable.userId, userIds[0]));
		expect(account).toMatchObject({ userId: userIds[0], accountId: '42', accountName: 'streamer' });
		expect(decryptTwitchToken(account.accessToken)).toBe('access-secret');
		expect(decryptTwitchToken(account.refreshToken)).toBe('refresh-secret');
		expect(
			await db.select().from(twitchAccountsTable).where(eq(twitchAccountsTable.userId, userIds[1]))
		).toEqual([]);
	});
});
