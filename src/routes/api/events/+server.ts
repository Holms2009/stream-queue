import { withApiRequest } from '@server/api';
import {
	startDonationAlertsForUser,
	stopDonationAlertsForUser
} from '@server/services/donation-alerts/presence';
import { createEventStream } from '@server/services/events';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = withApiRequest(async (event, session) =>
	createEventStream(session.userId, event.request.signal, {
		onFirst: startDonationAlertsForUser,
		onLast: stopDonationAlertsForUser
	})
);
