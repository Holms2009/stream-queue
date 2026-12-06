import { error } from '@sveltejs/kit';

import { getWidgetRequests } from '@server/widget';
import { countQueueRequests } from '@utils/request';
import { widgetTokenSchema } from '@utils/widget/validation';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, setHeaders }) => {
	const token = widgetTokenSchema.safeParse(params.token);

	if (!token.success) error(404, 'Виджет не найден');

	const requests = await getWidgetRequests(token.data);

	if (requests === null) error(404, 'Виджет не найден');

	setHeaders({ 'Cache-Control': 'no-store' });

	return { token: token.data, counters: countQueueRequests(requests) };
};
