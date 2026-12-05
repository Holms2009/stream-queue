import type { TRequest } from '@db/types';

import {
	applyStatusChanges,
	moveRequest,
	type RequestMove,
	type StatusChange,
	type UrgencyChange
} from './index';

export type RequestChange =
	| { type: 'statuses'; changes: StatusChange[] }
	| { type: 'move'; change: RequestMove }
	| { type: 'urgency'; change: UrgencyChange };

export type RequestOperation = RequestChange & { queueId: number };

export function applyRequestOperation(requests: TRequest[], operation: RequestChange): TRequest[] {
	switch (operation.type) {
		case 'statuses':
			return applyStatusChanges(requests, [operation.changes]);
		case 'urgency': {
			const { requestId, isUrgent, position } = operation.change;

			return requests.map((request) =>
				request.id === requestId ? { ...request, isUrgent, position } : request
			);
		}
		case 'move': {
			const { requestId, position } = operation.change;
			const moved = new Map(
				moveRequest(requests, requestId, position).map((request) => [request.id, request])
			);

			return requests.map((request) => moved.get(request.id) ?? request);
		}
	}
}

export function applyRequestOperations(
	requests: TRequest[],
	operations: RequestChange[]
): TRequest[] {
	return operations.reduce(applyRequestOperation, requests);
}
