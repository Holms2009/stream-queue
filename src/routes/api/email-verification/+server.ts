import { resendEmailVerification } from '@server/auth/email-verification';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, url }) => {
	if (!locals.session) return Response.json({ error: 'Требуется авторизация.' }, { status: 401 });

	try {
		const result = await resendEmailVerification(locals.session.userId, url.origin);

		if (result === 'not_found') {
			return Response.json({ error: 'Пользователь не найден.' }, { status: 404 });
		}

		return Response.json({ status: result });
	} catch (error) {
		console.error('Ошибка отправки письма подтверждения:', error);

		return Response.json({ error: 'Не удалось отправить письмо.' }, { status: 500 });
	}
};
