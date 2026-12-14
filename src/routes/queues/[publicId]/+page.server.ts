import { error } from '@sveltejs/kit';

import { getQueueByPublicId, getQueueRequests } from '@db/actions/queue';
import type { TPublicQueue } from '@utils/queue';
import { publicQueueIdSchema } from '@utils/queue/validation';
import { countQueueRequests, getActiveRequest, sortQueueRequests } from '@utils/request';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, setHeaders }) => {
	const publicId = publicQueueIdSchema.safeParse(params.publicId);

	if (!publicId.success) error(404, 'Очередь не найдена');

	const queue = await getQueueByPublicId(publicId.data);

	if (!queue) error(404, 'Очередь не найдена');

	const requests = await getQueueRequests(queue.userId, queue.id);
	const ordered = sortQueueRequests(requests);

	setHeaders({ 'Cache-Control': 'no-store' });

	return {
		title: queue.title,
		description: queue.description,
		activeRequest: getActiveRequest(requests) ?? null,
		waitingRequests: ordered.filter(({ status }) => status === 'waiting'),
		deferredRequests: ordered.filter(({ status }) => status === 'deferred'),
		counters: countQueueRequests(requests)
	} satisfies TPublicQueue;
};
