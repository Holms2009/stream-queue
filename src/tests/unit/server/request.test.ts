import { beforeEach, describe, expect, it, vi } from 'vitest';

import { db } from '@db';
import { getQueue } from '@db/actions/queue';
import { getLastRequestPosition, insertRequest } from '@db/actions/request';
import type { TDatabaseTransaction } from '@db/types';
import { createRequest } from '@server/request';
import { publishEvent } from '@server/services/events';

import { QUEUE } from '../../mock/queue';

vi.mock('@db/actions/request', () => ({ getLastRequestPosition: vi.fn(), insertRequest: vi.fn() }));
vi.mock('@db/actions/queue', () => ({ getQueue: vi.fn() }));
vi.mock('@db', () => ({ db: { transaction: vi.fn() } }));
vi.mock('@server/services/events', () => ({ publishEvent: vi.fn() }));

const transaction = {} as TDatabaseTransaction;

describe('создание заказа', () => {
	beforeEach(() => {
		vi.resetAllMocks();
		vi.mocked(db.transaction).mockImplementation(async (callback) => callback(transaction));
		vi.mocked(getQueue).mockResolvedValue({ id: QUEUE.queueId } as NonNullable<
			Awaited<ReturnType<typeof getQueue>>
		>);
		vi.mocked(getLastRequestPosition).mockResolvedValue(null);
	});
	it('удаляет пробелы по краям и передаёт данные в БД', async () => {
		expect(
			await createRequest({
				userId: QUEUE.userId,
				queueId: QUEUE.queueId,
				input: QUEUE.requestInput
			})
		).toEqual({ success: true });
		expect(insertRequest).toHaveBeenCalledExactlyOnceWith(
			{
				queueId: QUEUE.queueId,
				title: QUEUE.title,
				viewerName: QUEUE.viewerName,
				status: 'waiting',
				position: 1
			},
			transaction
		);
	});
	it.each([
		{ title: '', viewerName: QUEUE.viewerName, field: 'title' },
		{ title: QUEUE.tooLongTitle, viewerName: QUEUE.viewerName, field: 'title' },
		{ title: QUEUE.title, viewerName: ' ', field: 'viewerName' },
		{ title: QUEUE.title, viewerName: QUEUE.tooLongViewerName, field: 'viewerName' }
	])('возвращает ошибку для поля $field', async ({ title, viewerName, field }) => {
		const result = await createRequest({
			userId: QUEUE.userId,
			queueId: QUEUE.queueId,
			input: { title, viewerName }
		});
		if (result.success || result.reason !== 'invalid') throw new Error('Ожидалась ошибка поля');
		expect(result.errors.fieldErrors[field]).toBeDefined();
		expect(db.transaction).not.toHaveBeenCalled();
	});
	it('возвращает ошибку для недоступной очереди', async () => {
		vi.mocked(getQueue).mockResolvedValue(null);
		expect(
			await createRequest({
				userId: QUEUE.userId,
				queueId: QUEUE.queueId,
				input: QUEUE.requestInput
			})
		).toEqual({ success: false, reason: 'queue-not-found' });
	});
	it('отправляет событие только после завершения транзакции', async () => {
		const written = Promise.withResolvers<void>();
		const commit = Promise.withResolvers<void>();
		vi.mocked(db.transaction).mockImplementation(async (callback) => {
			const result = await callback(transaction);
			written.resolve();
			await commit.promise;
			return result;
		});

		const operation = createRequest({
			userId: QUEUE.userId,
			queueId: QUEUE.queueId,
			input: QUEUE.requestInput
		});

		try {
			await written.promise;
			expect(publishEvent).not.toHaveBeenCalled();
		} finally {
			commit.resolve();
		}

		await expect(operation).resolves.toEqual({ success: true });
		expect(publishEvent).toHaveBeenCalledExactlyOnceWith(
			`queue:${QUEUE.queueId}`,
			'queue:updated',
			null
		);
	});

	it('не отправляет событие при откате транзакции', async () => {
		const error = new Error('Не удалось завершить транзакцию');
		vi.mocked(db.transaction).mockImplementation(async (callback) => {
			await callback(transaction);
			throw error;
		});

		await expect(
			createRequest({ userId: QUEUE.userId, queueId: QUEUE.queueId, input: QUEUE.requestInput })
		).rejects.toThrow(error);
		expect(publishEvent).not.toHaveBeenCalled();
	});
});
