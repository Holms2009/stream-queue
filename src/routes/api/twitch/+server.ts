import { withApiRequest } from '@server/api';
import { disconnectTwitch, getTwitchConnection } from '@server/services/twitch';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = withApiRequest(async (_event, session) => {
	try {
		const connection = await getTwitchConnection(session.userId);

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
	await disconnectTwitch(session.userId);

	return new Response(null, { status: 204 });
});
