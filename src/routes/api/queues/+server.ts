import { addQueue } from '@db/actions/queue';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals }) => {
	if (!locals.session) return Response.json({ error: 'Требуется авторизация.' }, { status: 401 });

	try {
		const queue = await addQueue(locals.session.userId);
		if (!queue) return Response.json({ error: 'Не удалось создать очередь.' }, { status: 500 });
		return Response.json({ success: true });
	} catch (error) {
		console.error('Ошибка создания очереди:', error);
		return Response.json({ error: 'Не удалось создать очередь.' }, { status: 500 });
	}
};
