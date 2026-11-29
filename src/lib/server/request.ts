import { z } from 'zod';

import {
	getActiveRequest,
	getLastRequestPosition,
	getRequest,
	insertRequest,
	updateRequest,
	withRequestTransaction
} from '@db/actions/request';
import { getQueue, getQueueRequests } from '@db/actions/queue';
import type { requestsTable } from '@db/schema';
import type { CreateRequestData } from '../utils/request/validation';
import type { AppErrors } from '../utils/errors';
import { createRequestSchema, requestPositionSchema } from '../utils/request/validation';
import { moveRequest as reorderRequests } from '../utils/request';

export type RequestStatus = typeof requestsTable.$inferSelect.status;

export async function moveRequest(
	userId: number,
	queueId: number,
	requestId: number,
	position: number
) {
	return await withRequestTransaction(async (transaction) => {
		const queue = await getQueue(userId, queueId, transaction, true);

		if (!queue) return false;

		const requests = await getQueueRequests(userId, queueId, transaction);
		const selected = requests.find((request) => request.id === requestId);

		if (!selected || (selected.status !== 'waiting' && selected.status !== 'deferred')) {
			return false;
		}

		if (position > requests.filter((request) => request.status === selected.status).length) {
			return false;
		}

		for (const request of reorderRequests(requests, requestId, position)) {
			if (request.status === selected.status) {
				await updateRequest(request.id, { position: request.position }, transaction);
			}
		}

		return true;
	});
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
	return {
		success: await changeStatusInQueue(
			userId,
			queueId,
			requestId,
			status,
			parsedPosition.data ?? null
		)
	};
}

async function addRequest(userId: number, queueId: number, data: CreateRequestData) {
	return await withRequestTransaction(async (transaction) => {
		const queue = await getQueue(userId, queueId, transaction, true);

		if (!queue) return false;

		const position = ((await getLastRequestPosition(queue.id, 'waiting', transaction)) ?? 0) + 1;

		await insertRequest(
			{
				queueId: queue.id,
				title: data.title,
				url: data.url,
				viewerName: data.viewerName,
				status: 'waiting',
				position
			},
			transaction
		);

		return true;
	});
}

async function changeStatusInQueue(
	userId: number,
	queueId: number,
	requestId: number,
	status: RequestStatus,
	position: number | null
) {
	return await withRequestTransaction(async (transaction) => {
		const queue = await getQueue(userId, queueId, transaction, true);

		if (!queue) return false;

		const selected = await getRequest(requestId, queue.id, transaction);

		if (!selected) return false;

		await updateRequest(selected.id, { status, position }, transaction);

		return true;
	});
}

async function activateRequestInQueue(
	userId: number,
	queueId: number,
	requestId: number,
	activeRequestStatus: 'completed' | 'deferred'
) {
	return await withRequestTransaction(async (transaction) => {
		const queue = await getQueue(userId, queueId, transaction, true);

		if (!queue) return false;

		const selected = await getRequest(requestId, queue.id, transaction);

		if (!selected) return false;

		const active = await getActiveRequest(queue.id, transaction);

		if (active) {
			const position =
				activeRequestStatus === 'deferred'
					? ((await getLastRequestPosition(queue.id, 'deferred', transaction)) ?? 0) + 1
					: null;
			await updateRequest(active.id, { status: activeRequestStatus, position }, transaction);
		}

		await updateRequest(selected.id, { status: 'active', position: null }, transaction);

		return true;
	});
}
