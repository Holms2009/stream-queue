import { json } from '@sveltejs/kit';

import { changeRequestStatus } from '@server/request';
import { withApiRequest } from '@server/api';
import { requestIdsSchema, requestStatusSchema } from '../../../../lib/utils/request/validation';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = withApiRequest(async (_event, session, input) => {
	if (!input || typeof input !== 'object' || Array.isArray(input))
		return json({ error: 'Некорректные данные запроса.' }, { status: 400 });

	const ids = requestIdsSchema.safeParse(input);
	if (!ids.success) return json({ error: 'Не удалось изменить статус заказа. Обновите страницу.' }, { status: 400 });
	const { status, position } = input as Record<string, unknown>;
	const parsedStatus = requestStatusSchema.safeParse(status);
	if (!parsedStatus.success) return json({ error: 'Не удалось изменить статус заказа. Обновите страницу.' }, { status: 400 });
	try {
		const result = await changeRequestStatus({
			userId: session.userId,
			...ids.data,
			status: parsedStatus.data,
			position
		});
		if (!result.success) return json({ error: 'Не удалось изменить статус заказа. Обновите страницу.' }, { status: 400 });
		return json({ success: true });
	} catch (error) {
		console.error('Ошибка изменения статуса заказа:', error);
		return json({ error: 'Не удалось изменить статус заказа. Попробуйте позже.' }, { status: 500 });
	}
}, { json: true, requireJsonContentType: true });
