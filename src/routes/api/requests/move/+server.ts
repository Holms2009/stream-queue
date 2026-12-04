import { json } from '@sveltejs/kit';

import { moveRequest } from '@server/request';
import { withApiRequest } from '@server/api';
import { moveRequestSchema } from '../../../../lib/utils/request/validation';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = withApiRequest(async (_event, session, input) => {
	const parsed = moveRequestSchema.safeParse(input);
	if (!parsed.success) return json({ error: 'Не удалось переместить заказ. Обновите страницу.' }, { status: 400 });

	try {
		const { queueId, requestId, position } = parsed.data;
		const success = await moveRequest(session.userId, queueId, requestId, position);
		if (!success) return json({ error: 'Не удалось переместить заказ. Обновите страницу.' }, { status: 400 });
		return json({ success: true });
	} catch (error) {
		console.error('Ошибка перемещения заказа:', error);
		return json({ error: 'Не удалось переместить заказ. Попробуйте позже.' }, { status: 500 });
	}
}, { json: true, requireJsonContentType: true });
