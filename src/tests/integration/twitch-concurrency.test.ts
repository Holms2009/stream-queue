import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DATABASE_URL } from '$app/env/private';

import { db } from '@db';
import { queuesTable, twitchAccountsTable, usersTable } from '@db/schema';
import { getLatestQueueWithRequests } from '@server/queue';
import { getTwitchConnection } from '@server/services/twitch';
import { validateTwitchToken } from '@server/services/twitch/api';
import { encryptTwitchToken } from '@server/services/twitch/crypto';

import { REGISTRATION } from '../mock/registration';

vi.mock('$app/env/private', async (importOriginal) => ({
	...(await importOriginal<typeof import('$app/env/private')>()),
	TWITCH_ENCRYPTION_KEY: 'a'.repeat(64)
}));
vi.mock('@server/services/twitch/api', async (importOriginal) => ({
	...(await importOriginal<typeof import('@server/services/twitch/api')>()),
	validateTwitchToken: vi.fn()
}));

describe('параллельная проверка подключений Twitch', () => {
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

	it('позволяет загрузить очередь через тот же пул БД, пока 10 проверок ждут ответ Twitch', async () => {
		const expiresAt = new Date('2030-01-01');
		const release = Promise.withResolvers<void>();
		const users = await db
			.insert(usersTable)
			.values(
				Array.from({ length: 10 }, () => ({
					email: `vitest-${randomUUID()}@example.com`,
					passwordHash: REGISTRATION.testPasswordHash
				}))
			)
			.returning();
		userIds.push(...users.map(({ id }) => id));
		await db
			.insert(twitchAccountsTable)
			.values(
				userIds.map((userId) => ({
					userId,
					accountId: String(userId),
					accountName: 'streamer',
					accessToken: encryptTwitchToken(String(userId)),
					refreshToken: encryptTwitchToken('refresh-secret'),
					expiresAt
				}))
			);
		const [queue] = await db.insert(queuesTable).values({ userId: userIds[0] }).returning();
		vi.mocked(validateTwitchToken).mockImplementation(async (token) => {
			await release.promise;
			return { id: token, name: 'streamer', expiresAt };
		});
		const checks = Promise.allSettled(userIds.map((userId) => getTwitchConnection(userId)));
		let queueLoad: ReturnType<typeof getLatestQueueWithRequests> | undefined;

		try {
			await vi.waitFor(() => expect(validateTwitchToken).toHaveBeenCalledTimes(10));
			let loaded = false;
			queueLoad = getLatestQueueWithRequests(userIds[0]).then((result) => {
				loaded = true;
				return result;
			});
			await vi.waitFor(() => expect(loaded).toBe(true));
			expect(await queueLoad).toEqual({ queue, requests: [] });
		} finally {
			release.resolve();
			await Promise.allSettled([checks, queueLoad]);
		}

		expect(await checks).toEqual(
			userIds.map(() => ({ status: 'fulfilled', value: { status: 'connected', name: 'streamer' } }))
		);
	});
});
