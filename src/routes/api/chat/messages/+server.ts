import { withApiRequest } from '@server/api';
import { sendChatMessage } from '@server/chat';
import { sendChatMessageSchema } from '@utils/chat/validation';

import type { RequestHandler } from './$types';

export const POST: RequestHandler = withApiRequest(
	async (_event, session, input) => {
		const parsed = sendChatMessageSchema.safeParse(input);

		if (!parsed.success) {
			return Response.json({ error: 'Некорректный текст сообщения.' }, { status: 400 });
		}

		try {
			const results = await sendChatMessage(session.userId, parsed.data.text);

			return Response.json(results);
		} catch (error) {
			console.error('Не удалось отправить сообщение в чаты:', error);
			return Response.json({ error: 'Не удалось отправить сообщение в чаты.' }, { status: 500 });
		}
	},
	{ json: true, requireJsonContentType: true }
);
