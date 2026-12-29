import { withApiRequest } from '@server/api';
import { refreshSourceForUser } from '@server/services/sources';
import { saveTwitchRewards } from '@server/services/twitch/rewards';
import { twitchRewardSelectionSchema } from '@utils/twitch/validation';

import type { RequestHandler } from './$types';

export const POST: RequestHandler = withApiRequest(
	async (_event, session, input) => {
		const parsed = twitchRewardSelectionSchema.safeParse(input);
		if (!parsed.success) {
			return Response.json({ error: 'Некорректный список наград' }, { status: 400 });
		}

		const result = await saveTwitchRewards(session.userId, parsed.data.trackedRewardIds);
		if (result.status === 'ready' || result.status === 'revoked')
			refreshSourceForUser(session.userId, 'twitch');

		return Response.json(result, {
			status: result.status === 'invalid' ? 400 : 200,
			headers: { 'Cache-Control': 'no-store' }
		});
	},
	{ json: true, requireJsonContentType: true }
);
