import { updateDonationAlertsDonation } from '@db/actions/donation-alerts';
import { withApiRequest } from '@server/api';
import { deleteDonationSchema } from '@utils/inbox/validation';

import type { RequestHandler } from './$types';

export const POST: RequestHandler = withApiRequest(
	async (_event, session, input) => {
		const parsed = deleteDonationSchema.safeParse(input);
		if (!parsed.success)
			return Response.json({ error: 'Некорректные данные запроса.' }, { status: 400 });

		try {
			const deleted = await updateDonationAlertsDonation(session.userId, parsed.data.id, {
				isDeleted: true
			});
			if (!deleted) return Response.json({ error: 'Сообщение не найдено.' }, { status: 404 });

			return Response.json({ success: true });
		} catch (error) {
			console.error('Не удалось удалить сообщение:', error);
			return Response.json({ error: 'Не удалось удалить сообщение.' }, { status: 500 });
		}
	},
	{ json: true }
);
