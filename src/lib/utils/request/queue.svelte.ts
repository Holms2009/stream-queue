import type { TRequest } from '@db/types';

import { changeRequestUrgency, moveRequest, updateRequestStatuses } from './api';
import { applyRequestOperations, type RequestChange, type RequestOperation } from './operations';

type QueueSnapshot = { queueId: number; requests: TRequest[] };

function saveRequestOperation(operation: RequestOperation): Promise<void> {
	const { queueId } = operation;

	switch (operation.type) {
		case 'statuses':
			return updateRequestStatuses({ queueId, changes: operation.changes });
		case 'move':
			return moveRequest({ queueId, ...operation.change });
		case 'urgency': {
			const { requestId, isUrgent } = operation.change;

			return changeRequestUrgency({ queueId, requestId, isUrgent });
		}
	}
}

export function createRequestQueue({
	getSnapshot,
	refresh
}: {
	getSnapshot: () => QueueSnapshot;
	refresh: () => Promise<void>;
}) {
	let pending = $state.raw<RequestOperation[]>([]);
	let bases = $state.raw<Partial<Record<number, TRequest[]>>>({});
	let saving = $state(false);
	let needsRefresh = $state(false);
	let saved = 0;
	const requests = $derived.by(getRequests);

	function getRequests() {
		const { queueId, requests } = getSnapshot();
		return applyRequestOperations(
			bases[queueId] ?? requests,
			pending.filter((operation) => operation.queueId === queueId)
		);
	}

	function enqueue(change: RequestChange) {
		const { queueId, requests } = getSnapshot();
		if (!bases[queueId]) bases = { ...bases, [queueId]: requests };
		pending = [...pending, { ...change, queueId }];
		void save();
	}

	function reconcile() {
		const { queueId, requests } = getSnapshot();
		const confirmed = pending.slice(0, saved);
		const remaining = pending.slice(saved);
		const nextBases: Partial<Record<number, TRequest[]>> = {};

		for (const operation of remaining) {
			const id = operation.queueId;
			if (nextBases[id]) continue;
			const base = bases[id]!;
			nextBases[id] =
				id === queueId
					? requests
					: applyRequestOperations(
							base,
							confirmed.filter((item) => item.queueId === id)
						);
		}

		bases = nextBases;
		pending = remaining;
		saved = 0;
		needsRefresh = false;
	}

	async function synchronize() {
		try {
			await refresh();
			reconcile();
			return true;
		} catch (error) {
			console.error('Не удалось обновить очередь:', error);
			return false;
		}
	}

	async function save() {
		if (saving) return;
		saving = true;

		try {
			while (pending.length || needsRefresh) {
				if (needsRefresh) {
					if (!(await synchronize())) break;
					continue;
				}

				try {
					while (saved < pending.length) {
						await saveRequestOperation(pending[saved]);
						saved++;
					}
				} catch (error) {
					console.error('Не удалось сохранить изменения очереди:', error);
					pending = pending.slice(0, saved);
				}

				needsRefresh = true;
			}
		} finally {
			saving = false;
		}
	}

	return {
		get requests() {
			return requests;
		},
		get hasPending() {
			return pending.length > 0 || saving || needsRefresh;
		},
		get interactionDisabled() {
			return pending.some((operation) => operation.type !== 'statuses');
		},
		get dragDisabled() {
			return pending.some((operation) => operation.type === 'urgency');
		},
		enqueue
	};
}
