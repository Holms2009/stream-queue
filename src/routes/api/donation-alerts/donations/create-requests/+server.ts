import { withApiRequest } from '@server/api';
import { createRequestsFromDonation } from '@server/inbox';
import { createDonationRequestsSchema } from '@utils/inbox/validation';

import type { RequestHandler } from './$types';

export const POST: RequestHandler = withApiRequest(
	async (_event, session, input) => {
		const parsed = createDonationRequestsSchema.safeParse(input);
		if (!parsed.success)
			return Response.json({ error: 'Некорректные данные запроса.' }, { status: 400 });

		try {
			const { id, queueId, useVideoTitles, links } = parsed.data;
			const created = await createRequestsFromDonation(
				session.userId,
				queueId,
				id,
				useVideoTitles,
				links
			);
			if (!created)
				return Response.json({ error: 'Сообщение или очередь не найдены.' }, { status: 404 });
			return Response.json({ success: true });
		} catch (error) {
			console.error('Не удалось создать заказы из сообщения:', error);
			return Response.json({ error: 'Не удалось создать заказы.' }, { status: 500 });
		}
	},
	{ json: true }
);
