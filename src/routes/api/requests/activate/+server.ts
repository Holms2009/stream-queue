import { withApiRequest } from '@server/api';
import { activateRequest } from '@server/request';

import { activateRequestSchema } from '../../../../lib/utils/request/validation';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = withApiRequest(
	async (_event, session, input) => {
		if (!input || typeof input !== 'object' || Array.isArray(input)) {
			return Response.json({ error: 'Некорректные данные запроса.' }, { status: 400 });
		}

		const parsed = activateRequestSchema.safeParse(input);

		if (!parsed.success)
			return Response.json(
				{ error: 'Не удалось включить заказ. Обновите страницу.' },
				{ status: 400 }
			);
		try {
			const result = await activateRequest({ userId: session.userId, ...parsed.data });

			if (!result.success) {
				return Response.json(
					{ error: 'Не удалось включить заказ. Обновите страницу.' },
					{ status: 400 }
				);
			}

			return Response.json({ success: true });
		} catch (error) {
			console.error('Ошибка включения заказа:', error);

			return Response.json(
				{ error: 'Не удалось включить заказ. Попробуйте позже.' },
				{ status: 500 }
			);
		}
	},
	{ json: true, requireJsonContentType: true }
);
