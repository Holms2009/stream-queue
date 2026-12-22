import { randomUUID } from 'node:crypto';
import { db } from '@db';
import { addQueue } from '@db/actions/queue';
import { getLatestQueueWithRequests } from '@server/queue';
import { queuesTable, requestsTable, usersTable } from '@db/schema';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';

import { DATABASE_URL } from '$app/env/private';

import { REGISTRATION } from '../mock/registration';

describe('создание очереди', () => {
	let userId: number | undefined;
	afterEach(async () => {
		if (userId !== undefined) await db.delete(usersTable).where(eq(usersTable.id, userId));
	});
	it('создаёт последнюю очередь и сохраняет прежнюю с активным заказом', async () => {
		const url = new URL(DATABASE_URL);
		if (
			!['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname) ||
			url.port !== '5433' ||
			url.pathname !== '/local'
		)
			throw new Error('Интеграционный тест разрешено запускать только на локальной БД проекта');
		const [user] = await db
			.insert(usersTable)
			.values({
				email: `vitest-${randomUUID()}@example.com`,
				passwordHash: REGISTRATION.testPasswordHash
			})
			.returning();
		userId = user.id;
		const [old] = await db
			.insert(queuesTable)
			.values({ userId, createdAt: new Date('2026-01-01') })
			.returning();
		const [request] = await db
			.insert(requestsTable)
			.values({
				queueId: old.id,
				title: 'Заказ',
				viewerName: 'Зритель',
				status: 'active',
				position: null
			})
			.returning();
		const created = await addQueue(userId);
		expect(created).not.toBeNull();
		const latest = await getLatestQueueWithRequests(userId);
		expect(latest?.queue.id).toBe(created?.id);
		expect(latest?.requests).toEqual([]);
		const [preservedQueue] = await db.select().from(queuesTable).where(eq(queuesTable.id, old.id));
		const [preservedRequest] = await db
			.select()
			.from(requestsTable)
			.where(eq(requestsTable.id, request.id));
		expect(preservedQueue.id).toBe(old.id);
		expect(preservedRequest).toMatchObject({ queueId: old.id, status: 'active' });
	});
});
