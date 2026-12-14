import { randomUUID } from 'node:crypto';

import { db } from '@db';
import { getQueue, updateQueue } from '@db/actions/queue';
import { withApiRequest } from '@server/api';
import { publishEvent } from '@server/services/events';
import { queueIdSchema, queuePublicationSchema } from '@utils/queue/validation';

import type { RequestHandler } from './$types';

export const POST: RequestHandler = withApiRequest(
	async (event, session, input) => {
		const queueId = queueIdSchema.safeParse(event.params.queueId);
		const settings = queuePublicationSchema.safeParse(input);

		if (!queueId.success || !settings.success) {
			return Response.json({ error: 'Некорректные данные запроса.' }, { status: 400 });
		}

		try {
			const queue = await db.transaction(async (transaction) => {
				const current = await getQueue(session.userId, queueId.data, transaction, true);

				if (!current) return null;

				return updateQueue(
					session.userId,
					queueId.data,
					{ ...settings.data, publicId: current.publicId ?? randomUUID() },
					transaction
				);
			});

			if (!queue) return Response.json({ error: 'Очередь не найдена.' }, { status: 404 });

			publishEvent(`queue:${queue.id}`, 'queue:updated', null);

			return Response.json(queue);
		} catch (error) {
			console.error('Не удалось сохранить настройки публикации очереди:', error);

			return Response.json(
				{ error: 'Не удалось сохранить настройки публикации очереди.' },
				{ status: 500 }
			);
		}
	},
	{ json: true, requireJsonContentType: true }
);
