import { resendEmailVerification } from '@server/auth/email-verification';
import { withApiRequest } from '@server/api';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = withApiRequest(async ({ url }, session) => {
	try {
		const result = await resendEmailVerification(session.userId, url.origin);

		if (result === 'not_found') {
			return Response.json({ error: 'Пользователь не найден.' }, { status: 404 });
		}

		return Response.json({ status: result });
	} catch (error) {
		console.error('Ошибка отправки письма подтверждения:', error);

		return Response.json({ error: 'Не удалось отправить письмо.' }, { status: 500 });
	}
});
