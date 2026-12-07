import { withApiRequest } from '@server/api';
import {
	disconnectDonationAlerts,
	getDonationAlertsConnection
} from '@server/services/donation-alerts';
import { refreshDonationAlertsForUser } from '@server/services/donation-alerts/presence';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = withApiRequest(async (_event, session) => {
	try {
		const connection = await getDonationAlertsConnection(session.userId);

		if (connection.status === 'unavailable') {
			return Response.json(
				{ error: 'Не удалось получить состояние подключения.' },
				{ status: 502 }
			);
		}

		return Response.json(connection, { headers: { 'Cache-Control': 'no-store' } });
	} catch {
		return Response.json({ error: 'Не удалось получить состояние подключения.' }, { status: 502 });
	}
});

export const DELETE: RequestHandler = withApiRequest(async (_event, session) => {
	await disconnectDonationAlerts(session.userId);
	refreshDonationAlertsForUser(session.userId);

	return new Response(null, { status: 204 });
});
