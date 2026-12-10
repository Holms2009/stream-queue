import { randomUUID } from 'node:crypto';
import { db } from '@db';
import * as requestActions from '@db/actions/request';
import { queuesTable, requestsTable, usersTable } from '@db/schema';
import { activateRequest, updateRequestStatuses } from '@server/request';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DATABASE_URL } from '$app/env/private';

import { QUEUE } from '../mock/queue';
import { REGISTRATION } from '../mock/registration';

describe('переключение заказа в БД', () => {
	let userId: number;
	let queueId: number;
	let activeId: number;
	let selectedId: number;
	beforeEach(async () => {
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
		const [queue] = await db.insert(queuesTable).values({ userId }).returning();
		queueId = queue.id;
		const rows = await db
			.insert(requestsTable)
			.values([
				{ queueId, title: QUEUE.activeTitle, viewerName: QUEUE.viewerName, status: 'active' },
				{
					queueId,
					title: QUEUE.waitingTitle,
					viewerName: QUEUE.viewerName,
					status: 'waiting',
					position: 1
				},
				{
					queueId,
					title: QUEUE.deferredTitle,
					viewerName: QUEUE.viewerName,
					status: 'deferred',
					position: QUEUE.deferredPosition
				}
			])
			.returning();
		activeId = rows[0].id;
		selectedId = rows[1].id;
	});
	afterEach(async () => {
		vi.restoreAllMocks();
		if (userId !== undefined) await db.delete(usersTable).where(eq(usersTable.id, userId));
	});
	it.each(QUEUE.previousStatuses)(
		'переводит активный в %s и включает выбранный',
		async (activeRequestStatus) => {
			expect(
				await activateRequest({ userId, queueId, requestId: selectedId, activeRequestStatus })
			).toEqual({ success: true });
			const rows = await db.select().from(requestsTable).where(eq(requestsTable.queueId, queueId));
			expect(rows.find((row) => row.id === activeId)).toMatchObject({
				status: activeRequestStatus,
				position: activeRequestStatus === 'deferred' ? QUEUE.deferredPosition + 1 : 1
			});
			expect(rows.find((row) => row.id === selectedId)).toMatchObject({
				status: 'active',
				position: null
			});
		}
	);
	it('назначает общие последовательные позиции завершённым и удалённым заказам', async () => {
		expect(await updateRequestStatuses(userId, queueId, [
			{ requestId: activeId, status: 'completed', position: null },
			{ requestId: selectedId, status: 'deleted', position: null }
		])).toBe(true);
		const rows = await db.select().from(requestsTable).where(eq(requestsTable.queueId, queueId));
		expect(rows.find((row) => row.id === activeId)).toMatchObject({ status: 'completed', position: 1 });
		expect(rows.find((row) => row.id === selectedId)).toMatchObject({ status: 'deleted', position: 2 });
	});
	it('откатывает изменение активного заказа при ошибке включения выбранного', async () => {
		const original = requestActions.updateRequest;
		vi.spyOn(requestActions, 'updateRequest').mockImplementation(async (...args) => {
			if (args[0] === selectedId) throw new Error(REGISTRATION.databaseErrorMessage);
			return original(...args);
		});
		await expect(
			activateRequest({ userId, queueId, requestId: selectedId, activeRequestStatus: 'deferred' })
		).rejects.toThrow(REGISTRATION.databaseErrorMessage);
		const rows = await db.select().from(requestsTable).where(eq(requestsTable.queueId, queueId));
		expect(rows.find((row) => row.id === activeId)).toMatchObject({
			status: 'active',
			position: null
		});
		expect(rows.find((row) => row.id === selectedId)).toMatchObject({
			status: 'waiting',
			position: 1
		});
	});

	it('атомарно переключает заказы и откатывает изменения при ошибке', async () => {
		const changes = [
			{ requestId: activeId, status: 'completed' as const, position: null },
			{ requestId: selectedId, status: 'active' as const, position: null }
		];
		const original = requestActions.updateRequest;
		const update = vi.spyOn(requestActions, 'updateRequest').mockImplementation(async (...args) => {
			if (args[0] === selectedId) throw new Error(REGISTRATION.databaseErrorMessage);
			return original(...args);
		});
		await expect(updateRequestStatuses(userId, queueId, changes)).rejects.toThrow(REGISTRATION.databaseErrorMessage);
		let rows = await db.select().from(requestsTable).where(eq(requestsTable.queueId, queueId));
		expect(rows.find((row) => row.id === activeId)?.status).toBe('active');
		expect(rows.find((row) => row.id === selectedId)?.status).toBe('waiting');
		update.mockRestore();
		expect(await updateRequestStatuses(userId, queueId, changes)).toBe(true);
		rows = await db.select().from(requestsTable).where(eq(requestsTable.queueId, queueId));
		expect(rows.find((row) => row.id === activeId)?.status).toBe('completed');
		expect(rows.find((row) => row.id === selectedId)?.status).toBe('active');
	});

	it('не применяет пакет с заказом из другой очереди', async () => {
		const [other] = await db.insert(usersTable).values({
			email: `vitest-${randomUUID()}@example.com`,
			passwordHash: REGISTRATION.testPasswordHash
		}).returning();
		try {
			const [otherQueue] = await db.insert(queuesTable).values({ userId: other.id }).returning();
			const [otherRequest] = await db.insert(requestsTable).values({
				queueId: otherQueue.id, title: 'Чужой заказ', viewerName: 'Зритель', status: 'waiting'
			}).returning();
			const result = await updateRequestStatuses(userId, queueId, [
				{ requestId: activeId, status: 'completed', position: null },
				{ requestId: otherRequest.id, status: 'active', position: null }
			]);
			expect(result).toBe(false);
			const [active] = await db.select().from(requestsTable).where(eq(requestsTable.id, activeId));
			const [foreign] = await db.select().from(requestsTable).where(eq(requestsTable.id, otherRequest.id));
			expect(active.status).toBe('active');
			expect(foreign.status).toBe('waiting');
		} finally {
			await db.delete(usersTable).where(eq(usersTable.id, other.id));
		}
	});
});
