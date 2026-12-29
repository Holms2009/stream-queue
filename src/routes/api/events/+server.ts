import { withApiRequest } from '@server/api';
import { createEventStream } from '@server/services/events';
import { startSourcesForUser, stopSourcesForUser } from '@server/services/sources';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = withApiRequest(async (event, session) =>
	createEventStream(`user:${session.userId}`, event.request.signal, {
		onFirst: () => startSourcesForUser(session.userId),
		onLast: () => stopSourcesForUser(session.userId)
	})
);
