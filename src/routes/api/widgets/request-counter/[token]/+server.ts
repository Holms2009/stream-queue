import { getWidgetRequests } from '@server/widget';
import { countQueueRequests } from '@utils/request';
import { widgetTokenSchema } from '@utils/widget/validation';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
	const token = widgetTokenSchema.safeParse(params.token);

	if (!token.success) return new Response(null, { status: 404 });

	const requests = await getWidgetRequests(token.data);

	if (requests === null) return new Response(null, { status: 404 });

	return Response.json(
		{ counters: countQueueRequests(requests) },
		{ headers: { 'Cache-Control': 'no-store' } }
	);
};
