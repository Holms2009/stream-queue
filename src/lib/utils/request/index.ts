import type { TRequest } from '@db/types';
import type { RequestStatus } from '@server/request';

export type QueueGroup = 'waiting' | 'deferred';

type PositionedRequest = { position: number | null };
type QueueRequest = PositionedRequest & { id: number; status: string; isUrgent?: boolean };

export type StatusChange = {
	requestId: number;
	status: TRequest['status'];
	position: number | null;
};
export type RequestMove = { requestId: number; position: number };
export type UrgencyChange = { requestId: number; isUrgent: boolean; position: number | null };

export function getRequestStatusChange({
	requests,
	queueRequests,
	requestId,
	status
}: {
	requests: TRequest[];
	queueRequests: QueueRequest[];
	requestId: number;
	status: TRequest['status'];
}): StatusChange {
	const request = requests.find((item) => item.id === requestId);
	const position =
		status === 'waiting' || status === 'deferred'
			? getNextRequestPosition(queueRequests, status, request?.isUrgent)
			: status === 'completed' || status === 'deleted'
				? getNextHistoryPosition(requests)
				: null;

	return { requestId, status, position };
}

export function getRequestSwitchChanges({
	activeRequest,
	queueRequests,
	requests,
	requestId,
	status
}: {
	activeRequest: TRequest | undefined;
	queueRequests: QueueRequest[];
	requests: QueueRequest[];
	requestId: number;
	status: 'completed' | 'deferred';
}): StatusChange[] {
	const changes: StatusChange[] = [];

	if (activeRequest) {
		changes.push({
			requestId: activeRequest.id,
			status,
			position:
				status === 'deferred'
					? getNextRequestPosition(queueRequests, 'deferred')
					: getNextHistoryPosition(requests)
		});
	}

	return [...changes, { requestId, status: 'active', position: null }];
}

export function getRequestUrgencyChange({
	requests,
	requestId,
	isUrgent
}: {
	requests: TRequest[];
	requestId: number;
	isUrgent: boolean;
}): UrgencyChange | null {
	const request = requests.find((item) => item.id === requestId);

	if (!request || request.isUrgent === isUrgent) return null;

	return {
		requestId,
		isUrgent,
		position:
			request.status === 'waiting'
				? getNextRequestPosition(requests, 'waiting', isUrgent)
				: request.position
	};
}

export function getRequestMove({
	requests,
	requestId,
	position
}: {
	requests: QueueRequest[];
	requestId: number;
	position?: number;
}): RequestMove | null {
	const request = requests.find((item) => item.id === requestId);

	if (!request) return null;

	return {
		requestId,
		position: position ?? requests.filter((item) => sameRequestGroup(item, request)).length
	};
}

export function applyStatusChanges(requests: TRequest[], pending: StatusChange[][]): TRequest[] {
	return pending.reduce(
		(items, changes) =>
			items.map((request) => {
				const change = changes.find((item) => item.requestId === request.id);
				return change ? { ...request, status: change.status, position: change.position } : request;
			}),
		requests
	);
}

export function getActiveRequest<T extends { status: string }>(requests: T[]): T | undefined {
	return requests.find((request) => request.status === 'active');
}

export function getDisplayedQueueRequests(
	requests: TRequest[],
	urgency: UrgencyChange | null,
	moves: RequestMove[]
): TRequest[] {
	const items = requests.map((request) =>
		request.id === urgency?.requestId ? { ...request, ...urgency } : request
	);
	return moves.reduce(
		(result, move) => moveRequest(result, move.requestId, move.position),
		sortQueueRequests(items)
	);
}

export function hasUnfinishedQueueRequests(requests: TRequest[]): boolean {
	return requests.some(
		({ status }) => status === 'waiting' || status === 'deferred' || status === 'active'
	);
}

export function sameRequestGroup(a: QueueRequest, b: QueueRequest): boolean {
	return (
		a.status === b.status && (a.status !== 'waiting' || Boolean(a.isUrgent) === Boolean(b.isUrgent))
	);
}

export function sortQueueRequests<T extends QueueRequest>(requests: T[]): T[] {
	return requests
		.filter((request) => request.status === 'waiting' || request.status === 'deferred')
		.toSorted((a, b) => {
			if (a.status !== b.status) return a.status === 'waiting' ? -1 : 1;
			if (a.status === 'waiting' && Boolean(a.isUrgent) !== Boolean(b.isUrgent))
				return a.isUrgent ? -1 : 1;
			if (a.position === null && b.position !== null) return 1;
			if (a.position !== null && b.position === null) return -1;

			return (a.position ?? 0) - (b.position ?? 0) || a.id - b.id;
		});
}

export function sortHistoryRequests<T extends QueueRequest>(requests: T[]): T[] {
	return requests
		.filter((request) => request.status === 'completed' || request.status === 'deleted')
		.toSorted((a, b) => (b.position ?? 0) - (a.position ?? 0));
}

export function getNextHistoryPosition(requests: QueueRequest[]): number {
	return (
		Math.max(
			0,
			...requests
				.filter((request) => request.status === 'completed' || request.status === 'deleted')
				.map((request) => request.position ?? 0)
		) + 1
	);
}

export function getNextRequestPosition(
	requests: QueueRequest[],
	type: QueueGroup,
	isUrgent = false
): number {
	const arr = requests.filter((request) =>
		sameRequestGroup(request, { id: 0, position: null, status: type, isUrgent })
	);

	return Math.max(0, ...arr.map((request) => request.position ?? 0)) + 1;
}

export function moveRequest<T extends QueueRequest>(
	requests: T[],
	requestId: number,
	position: number
): T[] {
	const ordered = sortQueueRequests(requests);
	const request = ordered.find((item) => item.id === requestId);

	if (!request) return ordered;

	const group = ordered.filter((item) => sameRequestGroup(item, request));
	const index = group.findIndex((item) => item.id === requestId);

	group.splice(index, 1);
	group.splice(position - 1, 0, request);

	const moved = group.map((item, itemIndex) => ({ ...item, position: itemIndex + 1 }));

	return sortQueueRequests([
		...ordered.filter((item) => !sameRequestGroup(item, request)),
		...moved
	]);
}

export function countQueueRequests(requests: { status: RequestStatus; isUrgent?: boolean }[]) {
	const filtered = requests.filter(
		(request) => request.status === 'waiting' || request.status === 'deferred'
	);

	const counts = { overall: 0, waiting: 0, deferred: 0, urgent: 0, common: 0 };

	for (const request of filtered) {
		if (request.isUrgent) {
			counts.urgent += 1;
		} else {
			counts.common += 1;
		}

		if (request.status === 'waiting') {
			counts.waiting += 1;
		} else if (request.status === 'deferred') {
			counts.deferred += 1;
		}

		counts.overall += 1;
	}

	return counts;
}

export type DragRequest = TRequest;
