import { randomUUID } from 'node:crypto';
import { db } from '@db';
import { queuesTable, requestsTable, usersTable } from '@db/schema';
import { createRequest } from '@server/request';
import { asc, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { DATABASE_URL } from '$app/env/private';

import { QUEUE } from '../mock/queue';
import { REGISTRATION } from '../mock/registration';
import { actions } from '../../routes/(protected)/+page.server';

describe('добавление заказа в БД', () => {
	let userId: number | undefined;
	let otherUserId: number | undefined;
	let queueId: number;
	beforeEach(async () => {
		const url = new URL(DATABASE_URL);
		if (
			!['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname) ||
			url.port !== '5433' ||
			url.pathname !== '/local'
		)
			throw new Error('Интеграционный тест разрешено запускать только на локальной БД проекта');
		userId = undefined;
		otherUserId = undefined;
		const [user, other] = await db
			.insert(usersTable)
			.values([
				{
					email: `vitest-${randomUUID()}@example.com`,
					passwordHash: REGISTRATION.testPasswordHash
				},
				{ email: `vitest-${randomUUID()}@example.com`, passwordHash: REGISTRATION.testPasswordHash }
			])
			.returning();
		userId = user.id;
		otherUserId = other.id;
		const [queue] = await db.insert(queuesTable).values({ userId }).returning();
		queueId = queue.id;
	});
	it('сохраняет признак срочности и считает заказ без него обычным', async () => {
		async function add(isUrgent: boolean) {
			const form = new FormData();
			form.set('queueId', String(queueId));
			form.set('title', QUEUE.title);
			form.set('viewerName', QUEUE.viewerName);
			if (isUrgent) form.set('isUrgent', 'on');
			const event = {
				locals: { session: { userId } },
				request: new Request('http://localhost/', { method: 'POST', body: form })
			} as Parameters<typeof actions.addRequest>[0];
			return await actions.addRequest(event);
		}
		expect(await add(false)).toEqual({ status: 'success' });
		expect(await add(true)).toEqual({ status: 'success' });
		const rows = await db
			.select()
			.from(requestsTable)
			.where(eq(requestsTable.queueId, queueId))
			.orderBy(asc(requestsTable.id));
		expect(rows.map((row) => row.isUrgent)).toEqual([false, true]);
	});
	afterEach(async () => {
		if (userId !== undefined) await db.delete(usersTable).where(eq(usersTable.id, userId));
		if (otherUserId !== undefined)
			await db.delete(usersTable).where(eq(usersTable.id, otherUserId));
	});
	it.each([
		{ url: 'https://youtu.be/dQw4w9WgXcQ', expected: 'https://youtu.be/dQw4w9WgXcQ' },
		{ url: undefined, expected: null }
	])('сохраняет заказ с URL $url', async ({ url, expected }) => {
		const input = { title: QUEUE.title, viewerName: QUEUE.viewerName, ...(url ? { url } : {}) };
		expect(await createRequest({ userId: userId!, queueId, input })).toEqual({ success: true });
		const rows = await db.select().from(requestsTable).where(eq(requestsTable.queueId, queueId));
		expect(rows).toHaveLength(1);
		expect(rows[0].url).toBe(expected);
	});

	it('отклоняет некорректный URL', async () => {
		const input = { title: QUEUE.title, viewerName: QUEUE.viewerName, url: 'не ссылка' };
		expect(await createRequest({ userId: userId!, queueId, input })).toMatchObject({
			success: false,
			reason: 'invalid',
			errors: { fieldErrors: { url: expect.any(Array) } }
		});
		expect(
			await db.select().from(requestsTable).where(eq(requestsTable.queueId, queueId))
		).toHaveLength(0);
	});
	it('добавляет срочный заказ в конец его группы', async () => {
		const input = { title: QUEUE.title, viewerName: QUEUE.viewerName };
		await createRequest({ userId: userId!, queueId, input });
		await createRequest({ userId: userId!, queueId, input: { ...input, isUrgent: true } });
		await createRequest({ userId: userId!, queueId, input: { ...input, isUrgent: true } });
		const rows = await db.select().from(requestsTable).where(eq(requestsTable.queueId, queueId)).orderBy(asc(requestsTable.id));
		expect(rows.map(({ isUrgent, position }) => [isUrgent, position])).toEqual([[false, 1], [true, 1], [true, 2]]);
	});
	it('добавляет в конец ожидающих независимо от позиций отложенных', async () => {
		await db
			.insert(requestsTable)
			.values({
				queueId,
				title: QUEUE.deferredTitle,
				viewerName: QUEUE.viewerName,
				status: 'deferred',
				position: 10
			});
		const data = { title: QUEUE.title, viewerName: QUEUE.viewerName };
		expect(await createRequest({ userId: userId!, queueId, input: data })).toEqual({
			success: true
		});
		expect(await createRequest({ userId: userId!, queueId, input: data })).toEqual({
			success: true
		});
		const rows = await db
			.select()
			.from(requestsTable)
			.where(eq(requestsTable.queueId, queueId))
			.orderBy(asc(requestsTable.id));
		expect(
			rows.filter(({ status }) => status === 'waiting').map(({ position }) => position)
		).toEqual([1, 2]);
		expect(rows.filter(({ status }) => status === 'waiting').map(({ title }) => title)).toEqual([
			QUEUE.title,
			QUEUE.title
		]);
	});
	it('при одновременном добавлении сохраняет разные последовательные позиции', async () => {
		const data = { title: QUEUE.title, viewerName: QUEUE.viewerName };
		expect(
			await Promise.all([
				createRequest({ userId: userId!, queueId, input: data }),
				createRequest({ userId: userId!, queueId, input: data })
			])
		).toEqual([{ success: true }, { success: true }]);
		const rows = await db
			.select()
			.from(requestsTable)
			.where(eq(requestsTable.queueId, queueId))
			.orderBy(asc(requestsTable.position));
		expect(rows.map(({ position }) => position)).toEqual([1, 2]);
	});
	it('не добавляет заказ в чужую или несуществующую очередь', async () => {
		const data = { title: QUEUE.title, viewerName: QUEUE.viewerName };
		expect(await createRequest({ userId: otherUserId!, queueId, input: data })).toEqual({
			success: false,
			reason: 'queue-not-found'
		});
		expect(await createRequest({ userId: userId!, queueId: QUEUE.missingId, input: data })).toEqual(
			{ success: false, reason: 'queue-not-found' }
		);
		expect(
			await db.select().from(requestsTable).where(eq(requestsTable.queueId, queueId))
		).toHaveLength(0);
	});
});
