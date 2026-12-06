import { error } from '@sveltejs/kit';

import { getWidgetKey } from '@db/actions/widget';
import { REQUEST_COUNTER_WIDGET } from '@utils/widget/validation';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) error(401, 'Требуется авторизация');

	const widgetKey = await getWidgetKey(locals.user.id, REQUEST_COUNTER_WIDGET);

	return {
		email: locals.user.email,
		emailVerified: locals.user.emailVerified,
		widgetTokens: { [REQUEST_COUNTER_WIDGET]: widgetKey?.token ?? null }
	};
};
