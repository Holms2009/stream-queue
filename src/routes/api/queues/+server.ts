import { addQueue } from '@db/actions/queue';
import { withApiRequest } from '@server/api';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = withApiRequest(async (_event, session) => {
	try {
		const queue = await addQueue(session.userId);
		if (!queue) return Response.json({ error: 'Не удалось создать очередь.' }, { status: 500 });
		return Response.json({ success: true });
	} catch (error) {
		console.error('Ошибка создания очереди:', error);
		return Response.json({ error: 'Не удалось создать очередь.' }, { status: 500 });
	}
});
