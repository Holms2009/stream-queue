import { z } from 'zod';

import { changePassword } from '@server/auth/password';

import { changePasswordSchema } from '../../../lib/utils/auth/validation';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.session) return Response.json({ error: 'Требуется авторизация.' }, { status: 401 });

	let input: unknown;

	try {
		input = await request.json();
	} catch {
		return Response.json({ error: 'Некорректный запрос.' }, { status: 400 });
	}

	const parsed = changePasswordSchema.safeParse(input);

	if (!parsed.success) {
		return Response.json({ errors: z.flattenError(parsed.error) }, { status: 400 });
	}

	try {
		const changed = await changePassword(locals.session.userId, locals.session.id, parsed.data);

		if (!changed) {
			return Response.json({ error: 'Неверный текущий пароль.' }, { status: 400 });
		}

		return Response.json({ success: true });
	} catch (error) {
		console.error('Ошибка смены пароля:', error);

		return Response.json({ error: 'Не удалось изменить пароль.' }, { status: 500 });
	}
};
