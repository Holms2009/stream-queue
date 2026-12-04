import { withApiRequest } from '@server/api';
import { updateRequestStatuses } from '@server/request';
import { updateRequestStatusesSchema } from '../../../../lib/utils/request/validation';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = withApiRequest(async (_event, session, input) => {
	const parsed = updateRequestStatusesSchema.safeParse(input);
	if (!parsed.success) return Response.json({ error: 'Некорректные данные запроса.' }, { status: 400 });
	try {
		const { queueId, changes } = parsed.data;
		if (!(await updateRequestStatuses(session.userId, queueId, changes)))
			return Response.json({ error: 'Заказ или очередь не найдены.' }, { status: 404 });
		return Response.json({ success: true });
	} catch (error) {
		console.error('Не удалось изменить статусы заказов:', error);
		return Response.json({ error: 'Не удалось изменить статусы заказов.' }, { status: 500 });
	}
}, { json: true, requireJsonContentType: true });
