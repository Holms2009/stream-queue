import { withApiRequest } from '@server/api';
import { issueWidgetKey } from '@server/widget';
import { widgetKeyRequestSchema } from '@utils/widget/validation';

import type { RequestHandler } from './$types';

export const POST: RequestHandler = withApiRequest(
	async (_event, session, input) => {
		const parsed = widgetKeyRequestSchema.safeParse(input);

		if (!parsed.success) {
			return Response.json({ error: 'Некорректные данные запроса.' }, { status: 400 });
		}

		const token = await issueWidgetKey(session.userId, parsed.data.widgetType);

		return Response.json({ token }, { headers: { 'Cache-Control': 'no-store' } });
	},
	{ json: true }
);
