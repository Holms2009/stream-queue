import { getLatestQueue, getQueueRequests } from '@db/actions/queue';

export async function getLatestQueueWithRequests(userId: number) {
	const queue = await getLatestQueue(userId);

	if (!queue) return null;

	const requests = await getQueueRequests(userId, queue.id);

	return { queue, requests };
}
