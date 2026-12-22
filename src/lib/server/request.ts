import { z } from 'zod';

import { db } from '@db';
import { getQueue, getQueueRequests } from '@db/actions/queue';
import {
	getActiveRequest,
	getLastRequestPosition,
	getRequest,
	insertRequest,
	updateRequest
} from '@db/actions/request';
import type { requestsTable } from '@db/schema';
import { publishEvent } from '@server/services/events';

import type { AppErrors } from '../utils/errors';
import {
	getNextHistoryPosition,
	moveRequest as reorderRequests,
	sameRequestGroup
} from '../utils/request';
import type { CreateRequestData, updateRequestStatusesSchema } from '../utils/request/validation';
import { createRequestSchema, requestPositionSchema } from '../utils/request/validation';

export type RequestStatus = typeof requestsTable.$inferSelect.status;

export async function updateRequestStatuses(
	userId: number,
	queueId: number,
	changes: z.output<typeof updateRequestStatusesSchema>['changes']
) {
	const updated = await db.transaction(async (transaction) => {
		const queue = await getQueue(userId, queueId, transaction, true);
		if (!queue) return false;
		for (const change of changes) {
			if (!(await getRequest(change.requestId, queue.id, transaction))) return false;
		}
		for (const change of changes) {
			const historyPosition =
				change.status === 'completed' || change.status === 'deleted'
					? getNextHistoryPosition(await getQueueRequests(userId, queueId, transaction))
					: (change.position ?? null);
			await updateRequest(
				change.requestId,
				{ status: change.status, position: historyPosition },
				transaction
			);
		}
		return true;
	});

	if (updated) publishEvent(`queue:${queueId}`, 'queue:updated', null);

	return updated;
}

export async function moveRequest(
	userId: number,
	queueId: number,
	requestId: number,
	position: number
) {
	const updated = await db.transaction(async (transaction) => {
		const queue = await getQueue(userId, queueId, transaction, true);

		if (!queue) return false;

		const requests = await getQueueRequests(userId, queueId, transaction);
		const selected = requests.find((request) => request.id === requestId);

		if (!selected || (selected.status !== 'waiting' && selected.status !== 'deferred')) {
			return false;
		}

		if (position > requests.filter((request) => sameRequestGroup(request, selected)).length) {
			return false;
		}

		for (const request of reorderRequests(requests, requestId, position)) {
			if (sameRequestGroup(request, selected)) {
				await updateRequest(request.id, { position: request.position }, transaction);
			}
		}

		return true;
	});

	if (updated) publishEvent(`queue:${queueId}`, 'queue:updated', null);

	return updated;
}

export async function createRequest({
	userId,
	queueId,
	input
}: {
	userId: number;
	queueId: number;
	input: unknown;
}) {
	const result = createRequestSchema.safeParse(input);

	if (!result.success) {
		const errors: AppErrors = z.flattenError(result.error);

		return { success: false as const, reason: 'invalid' as const, errors };
	}

	const added = await addRequest(userId, queueId, result.data);

	if (!added) return { success: false as const, reason: 'queue-not-found' as const };

	publishEvent(`queue:${queueId}`, 'queue:updated', null);

	return { success: true as const };
}

export async function activateRequest({
	userId,
	queueId,
	requestId,
	activeRequestStatus = 'completed'
}: {
	userId: number;
	queueId: number;
	requestId: number;
	activeRequestStatus?: 'completed' | 'deferred';
}) {
	const activated = await activateRequestInQueue(userId, queueId, requestId, activeRequestStatus);

	if (activated) publishEvent(`queue:${queueId}`, 'queue:updated', null);

	return { success: activated };
}

export async function changeRequestStatus({
	userId,
	queueId,
	requestId,
	status,
	position
}: {
	userId: number;
	queueId: number;
	requestId: number;
	status: RequestStatus;
	position?: unknown;
}) {
	const parsedPosition = requestPositionSchema.safeParse(position);
	if (!parsedPosition.success) {
		return { success: false as const };
	}
	const success = await changeStatusInQueue(
		userId,
		queueId,
		requestId,
		status,
		parsedPosition.data ?? null
	);

	if (success) publishEvent(`queue:${queueId}`, 'queue:updated', null);

	return { success };
}

async function addRequest(userId: number, queueId: number, data: CreateRequestData) {
	return await db.transaction(async (transaction) => {
		const queue = await getQueue(userId, queueId, transaction, true);

		if (!queue) return false;

		const position =
			((await getLastRequestPosition(queue.id, 'waiting', transaction, data.isUrgent ?? false)) ??
				0) + 1;

		await insertRequest(
			{
				queueId: queue.id,
				title: data.title,
				url: data.url,
				viewerName: data.viewerName,
				isUrgent: data.isUrgent,
				status: 'waiting',
				position
			},
			transaction
		);

		return true;
	});
}

export async function changeRequestUrgency(
	userId: number,
	queueId: number,
	requestId: number,
	isUrgent: boolean
) {
	const updated = await db.transaction(async (transaction) => {
		const queue = await getQueue(userId, queueId, transaction, true);

		if (!queue) return false;

		const selected = await getRequest(requestId, queue.id, transaction);

		if (!selected) return false;
		if (selected.isUrgent === isUrgent) return true;

		const position =
			selected.status === 'waiting'
				? ((await getLastRequestPosition(queue.id, 'waiting', transaction, isUrgent)) ?? 0) + 1
				: selected.position;

		await updateRequest(selected.id, { isUrgent, position }, transaction);

		return true;
	});

	if (updated) publishEvent(`queue:${queueId}`, 'queue:updated', null);

	return updated;
}

async function changeStatusInQueue(
	userId: number,
	queueId: number,
	requestId: number,
	status: RequestStatus,
	position: number | null
) {
	return await db.transaction(async (transaction) => {
		const queue = await getQueue(userId, queueId, transaction, true);

		if (!queue) return false;

		const selected = await getRequest(requestId, queue.id, transaction);

		if (!selected) return false;

		const nextPosition =
			status === 'completed' || status === 'deleted'
				? getNextHistoryPosition(await getQueueRequests(userId, queueId, transaction))
				: position;
		await updateRequest(selected.id, { status, position: nextPosition }, transaction);

		return true;
	});
}

async function activateRequestInQueue(
	userId: number,
	queueId: number,
	requestId: number,
	activeRequestStatus: 'completed' | 'deferred'
) {
	return await db.transaction(async (transaction) => {
		const queue = await getQueue(userId, queueId, transaction, true);

		if (!queue) return false;

		const selected = await getRequest(requestId, queue.id, transaction);

		if (!selected) return false;

		const active = await getActiveRequest(queue.id, transaction);

		if (active) {
			const position =
				activeRequestStatus === 'deferred'
					? ((await getLastRequestPosition(queue.id, 'deferred', transaction)) ?? 0) + 1
					: getNextHistoryPosition(await getQueueRequests(userId, queueId, transaction));
			await updateRequest(active.id, { status: activeRequestStatus, position }, transaction);
		}

		await updateRequest(selected.id, { status: 'active', position: null }, transaction);

		return true;
	});
}
