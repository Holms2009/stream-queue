import { error } from '@sveltejs/kit';

import { getQueueByPublicId } from '@db/actions/queue';
import { createEventStream } from '@server/services/events';
import { publicQueueIdSchema } from '@utils/queue/validation';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, request }) => {
	const publicId = publicQueueIdSchema.safeParse(params.publicId);

	if (!publicId.success) error(404, 'Очередь не найдена');

	const queue = await getQueueByPublicId(publicId.data);

	if (!queue) error(404, 'Очередь не найдена');

	return createEventStream(`queue:${queue.id}`, request.signal);
};
