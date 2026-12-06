import { describe, expect, it } from 'vitest';

import { countQueueRequests } from '@utils/request';

describe('подсчёт заказов очереди', () => {
	it('учитывает ожидающие и отложенные заказы по признаку срочности', () => {
		const counts = countQueueRequests([
			{ status: 'waiting', isUrgent: true },
			{ status: 'waiting', isUrgent: false },
			{ status: 'deferred', isUrgent: true },
			{ status: 'deferred', isUrgent: false },
			{ status: 'active', isUrgent: true },
			{ status: 'completed', isUrgent: false },
			{ status: 'deleted', isUrgent: true }
		]);

		expect(counts).toEqual({ overall: 4, waiting: 2, deferred: 2, urgent: 2, common: 2 });
	});
});
