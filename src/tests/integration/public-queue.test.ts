import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, inject, it } from 'vitest';

import { DATABASE_URL } from '$app/env/private';

import { db } from '@db';
import { queuesTable, requestsTable, usersDataTable, usersTable } from '@db/schema';
import { createSession, generateSessionToken } from '@server/auth/session';

import { load } from '../../routes/queues/[publicId]/+page.server';
import { REGISTRATION } from '../mock/registration';

const origin = inject('integrationOrigin');
async function readFrame(reader: ReadableStreamDefaultReader<Uint8Array>) {
	const decoder = new TextDecoder();
	let frame = '';

	while (!frame.endsWith('\n\n')) {
		const { value, done } = await reader.read();
		if (done) throw new Error('Поток событий закрыт');
		frame += decoder.decode(value, { stream: true });
	}

	return frame;
}

describe('публичный доступ к очереди', () => {
	const userIds: number[] = [];

	beforeEach(() => {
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

	async function createUser() {
		const [user] = await db
			.insert(usersTable)
			.values({
				email: `vitest-${randomUUID()}@example.com`,
				passwordHash: REGISTRATION.testPasswordHash
			})
			.returning();
		userIds.push(user.id);
		await db.insert(usersDataTable).values({ userId: user.id });
		return user.id;
	}

	async function createCookie(userId: number) {
		const token = generateSessionToken();
		await createSession(token, userId);
		return `sq_sid=${token}`;
	}

	function loadQueue(publicId: string) {
		return load({ params: { publicId }, setHeaders: () => undefined } as unknown as Parameters<
			typeof load
		>[0]);
	}

	function savePublication(queueId: number, cookie: string, title: string) {
		return fetch(`${origin}/api/queues/${queueId}/publication`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Cookie: cookie, Origin: origin },
			body: JSON.stringify({ title, description: 'Правила очереди' }),
			redirect: 'manual'
		});
	}

	it('возвращает выбранную очередь в нужном порядке с полными данными заказов', async () => {
		const userId = await createUser();
		const publicId = randomUUID();
		const [queue, latest] = await db
			.insert(queuesTable)
			.values([
				{
					userId,
					publicId,
					title: 'Клипы',
					description: 'Правила очереди',
					createdAt: new Date('2026-01-01')
				},
				{
					userId,
					publicId: randomUUID(),
					title: 'Другая очередь',
					createdAt: new Date('2026-01-02')
				}
			])
			.returning();
		const requests = await db
			.insert(requestsTable)
			.values(
				[
					{ status: 'waiting' as const, title: 'Обычный', position: 1, isUrgent: false },
					{ status: 'waiting' as const, title: 'Второй срочный', position: 2, isUrgent: true },
					{ status: 'waiting' as const, title: 'Первый срочный', position: 1, isUrgent: true },
					{ status: 'deferred' as const, title: 'Отложенный срочный', position: 2, isUrgent: true },
					{
						status: 'deferred' as const,
						title: 'Отложенный обычный',
						position: 1,
						isUrgent: false
					},
					{ status: 'active' as const, title: 'Текущий', position: null, isUrgent: false },
					{ status: 'completed' as const, title: 'Завершённый', position: 1, isUrgent: false },
					{ status: 'deleted' as const, title: 'Удалённый', position: 2, isUrgent: false }
				].map((request) => ({
					...request,
					queueId: queue.id,
					viewerName: 'Зритель',
					description: 'Описание заказа',
					url: 'https://example.com/private'
				}))
			)
			.returning();
		await db
			.insert(requestsTable)
			.values({
				queueId: latest.id,
				title: 'Заказ другой очереди',
				viewerName: 'Другой зритель',
				status: 'waiting'
			});

		expect(await loadQueue(publicId)).toEqual({
			title: 'Клипы',
			description: 'Правила очереди',
			activeRequest: requests[5],
			waitingRequests: [requests[2], requests[1], requests[0]],
			deferredRequests: [requests[4], requests[3]],
			counters: { overall: 5, waiting: 3, deferred: 2, urgent: 3, common: 2 }
		});
	});

	it('показывает новую очередь без сохранения и возвращает 404 для неверной ссылки', async () => {
		const userId = await createUser();
		const [queue] = await db.insert(queuesTable).values({ userId }).returning();

		expect(await loadQueue(queue.publicId)).toEqual({
			title: null,
			description: null,
			activeRequest: null,
			waitingRequests: [],
			deferredRequests: [],
			counters: { overall: 0, waiting: 0, deferred: 0, urgent: 0, common: 0 }
		});
		for (const address of [String(queue.id), randomUUID(), 'not-a-uuid']) {
			await expect(loadQueue(address)).rejects.toMatchObject({ status: 404 });
			const response = await fetch(`${origin}/queues/${address}/events`, { redirect: 'manual' });
			expect(response.status).toBe(404);
		}
	});

	it('разрешает публикацию только владельцу и сохраняет ссылку при обновлении настроек', async () => {
		const ownerId = await createUser();
		const otherId = await createUser();
		const [queue] = await db.insert(queuesTable).values({ userId: ownerId }).returning();
		const ownerCookie = await createCookie(ownerId);
		const otherCookie = await createCookie(otherId);

		const forbidden = await savePublication(queue.id, otherCookie, 'Чужое название');
		expect(forbidden.status).toBe(404);
		const [unchanged] = await db.select().from(queuesTable).where(eq(queuesTable.id, queue.id));
		expect(unchanged).toEqual(queue);

		const published = await savePublication(queue.id, ownerCookie, 'Клипы');
		expect(published.status).toBe(200);
		const publication = await published.json();
		expect(publication).toEqual({
			...queue,
			createdAt: queue.createdAt.toISOString(),
			title: 'Клипы',
			description: 'Правила очереди',
			publicId: queue.publicId
		});
		const updated = await savePublication(queue.id, ownerCookie, 'Игры');
		expect(updated.status).toBe(200);
		expect(await updated.json()).toEqual({ ...publication, title: 'Игры' });

		const cleared = await savePublication(queue.id, ownerCookie, '  ');
		expect(cleared.status).toBe(200);
		expect(await cleared.json()).toEqual({ ...publication, title: null });

		const restored = await savePublication(queue.id, ownerCookie, 'Игры');
		expect(restored.status).toBe(200);

		expect(await loadQueue(publication.publicId)).toEqual({
			title: 'Игры',
			description: 'Правила очереди',
			activeRequest: null,
			waitingRequests: [],
			deferredRequests: [],
			counters: { overall: 0, waiting: 0, deferred: 0, urgent: 0, common: 0 }
		});
	});

	it('при параллельном сохранении настроек сохраняет publicId очереди', async () => {
		const userId = await createUser();
		const [queue] = await db.insert(queuesTable).values({ userId }).returning();
		const cookie = await createCookie(userId);

		const responses = await Promise.all([
			savePublication(queue.id, cookie, 'Клипы'),
			savePublication(queue.id, cookie, 'Игры')
		]);

		expect(responses.map(({ status }) => status)).toEqual([200, 200]);

		const [first, second] = await Promise.all(responses.map((response) => response.json()));

		expect(first.publicId).toBe(queue.publicId);
		expect(second.publicId).toBe(first.publicId);

		const [saved] = await db.select().from(queuesTable).where(eq(queuesTable.id, queue.id));

		expect(saved.publicId).toBe(first.publicId);
	});
	it('передаёт гостю сигнал об изменении опубликованной очереди', async () => {
		const userId = await createUser();
		const publicId = randomUUID();
		const [queue] = await db.insert(queuesTable).values({ userId, publicId }).returning();
		const cookie = await createCookie(userId);
		const controller = new AbortController();
		let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;

		try {
			const response = await fetch(`${origin}/queues/${publicId}/events`, {
				signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
				redirect: 'manual'
			});

			expect(response.status).toBe(200);
			expect(response.headers.get('content-type')).toContain('text/event-stream');
			if (!response.body) throw new Error('Поток событий отсутствует');
			reader = response.body.getReader();
			expect(await readFrame(reader)).toBe(': connected\n\n');

			const updated = await savePublication(queue.id, cookie, 'Игры');

			expect(updated.status).toBe(200);
			expect(await readFrame(reader)).toBe('data: {"type":"queue:updated","data":null}\n\n');
			expect(await loadQueue(publicId)).toMatchObject({ title: 'Игры' });
		} finally {
			controller.abort();
			await reader?.cancel().catch(() => undefined);
		}
	});
});
