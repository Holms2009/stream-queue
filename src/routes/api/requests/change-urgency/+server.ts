import { withApiRequest } from '@server/api';
import { changeRequestUrgency } from '@server/request';

import { changeRequestUrgencySchema } from '../../../../lib/utils/request/validation';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = withApiRequest(
	async (_event, session, input) => {
		const parsed = changeRequestUrgencySchema.safeParse(input);

		if (!parsed.success)
			return Response.json({ error: 'Некорректные данные запроса.' }, { status: 400 });
		try {
			const { queueId, requestId, isUrgent } = parsed.data;
			const success = await changeRequestUrgency(session.userId, queueId, requestId, isUrgent);

			if (!success) return Response.json({ error: 'Заказ не найден.' }, { status: 404 });

			return Response.json({ success: true });
		} catch (error) {
			console.error('Не удалось изменить срочность заказа:', error);

			return Response.json({ error: 'Не удалось изменить срочность заказа.' }, { status: 500 });
		}
	},
	{ json: true }
);
