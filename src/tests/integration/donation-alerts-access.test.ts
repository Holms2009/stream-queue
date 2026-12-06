import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { DATABASE_URL } from '$app/env/private';

import { db } from '@db';
import { donationAlertsAccountsTable, usersTable } from '@db/schema';
import { encryptDonationAlertsToken } from '@server/services/donation-alerts/crypto';

import { DELETE, GET } from '../../routes/api/donation-alerts/+server';
import { REGISTRATION } from '../mock/registration';

vi.mock('$app/env/private', async (importOriginal) => ({
	...(await importOriginal<typeof import('$app/env/private')>()),
	DONATION_ALERTS_ENCRYPTION_KEY: 'a'.repeat(64)
}));

describe('доступ к подключению DonationAlerts', () => {
	const userIds: number[] = [];

	beforeAll(async () => {
		const url = new URL(DATABASE_URL);
		if (
			!['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname) ||
			url.port !== '5433' ||
			url.pathname !== '/local'
		)
			throw new Error('Интеграционный тест разрешено запускать только на локальной БД проекта');

		for (let i = 0; i < 2; i++) {
			const [user] = await db
				.insert(usersTable)
				.values({
					email: `vitest-${randomUUID()}@example.com`,
					passwordHash: REGISTRATION.testPasswordHash
				})
				.returning();
			userIds.push(user.id);
		}
		await db
			.insert(donationAlertsAccountsTable)
			.values({
				userId: userIds[0],
				accountId: '42',
				accountName: 'streamer',
				accessRevoked: true,
				accessToken: encryptDonationAlertsToken('access-secret'),
				refreshToken: encryptDonationAlertsToken('refresh-secret'),
				expiresAt: new Date('2030-01-01')
			});
	});

	afterAll(async () => {
		for (const id of userIds) await db.delete(usersTable).where(eq(usersTable.id, id));
	});

	it('не раскрывает токены и не позволяет другому пользователю прочитать или удалить подключение', async () => {
		const event = (userId: number) =>
			({ locals: { session: { userId } } }) as Parameters<typeof GET>[0];
		const foreign = await GET(event(userIds[1]));
		expect(await foreign.json()).toEqual({ status: 'disconnected' });
		expect((await DELETE(event(userIds[1]))).status).toBe(204);
		const own = await GET(event(userIds[0]));
		expect(await own.json()).toEqual({ status: 'revoked', name: 'streamer' });
		const stored = await db
			.select()
			.from(donationAlertsAccountsTable)
			.where(eq(donationAlertsAccountsTable.userId, userIds[0]));
		expect(stored).toHaveLength(1);
	});
});
