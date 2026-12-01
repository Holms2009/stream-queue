import { deleteSession } from '@db/actions/session';
import { deleteSessionTokenCookie } from '@server/auth/session';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
	const { session } = event.locals;

	if (!session) return Response.json({ error: 'Требуется авторизация.' }, { status: 401 });

	try {
		await deleteSession(session.id);
		deleteSessionTokenCookie(event);
		return Response.json({ success: true });
	} catch (error) {
		console.error('Ошибка выхода из аккаунта:', error);
		return Response.json({ error: 'Не удалось выйти из аккаунта.' }, { status: 500 });
	}
};
