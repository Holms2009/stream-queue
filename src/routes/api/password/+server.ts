import { z } from 'zod';

import { changePassword } from '@server/auth/password';
import { withApiRequest } from '@server/api';

import { changePasswordSchema } from '../../../lib/utils/auth/validation';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = withApiRequest(async (_event, session, input) => {
	const parsed = changePasswordSchema.safeParse(input);

	if (!parsed.success) {
		return Response.json({ errors: z.flattenError(parsed.error) }, { status: 400 });
	}

	try {
		const changed = await changePassword(session.userId, session.id, parsed.data);

		if (!changed) {
			return Response.json({ error: 'Неверный текущий пароль.' }, { status: 400 });
		}

		return Response.json({ success: true });
	} catch (error) {
		console.error('Ошибка смены пароля:', error);

		return Response.json({ error: 'Не удалось изменить пароль.' }, { status: 500 });
	}
}, { json: true, invalidJsonError: 'Некорректный запрос.' });
