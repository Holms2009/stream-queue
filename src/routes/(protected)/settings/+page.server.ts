import { error } from '@sveltejs/kit';

import { getWidgetKey } from '@db/actions/widget';
import { getTwitchAccountDetails } from '@server/services/twitch';
import { REQUEST_COUNTER_WIDGET } from '@utils/widget/validation';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) error(401, 'Требуется авторизация');

	const widgetKey = await getWidgetKey(locals.user.id, REQUEST_COUNTER_WIDGET);
	const twitchConnection = import.meta.env.DEV
		? {
				status: 'connected' as const,
				name: 'streamer',
				rewards: [
					{ id: '1', title: 'Заказать песню', cost: 1000 },
					{ id: '2', title: 'Посмотреть клип', cost: 2500 },
					{ id: '3', title: 'Выбрать игру', cost: 5000 }
				],
				trackedRewardIds: ['1']
			}
		: await getTwitchAccountDetails(locals.user.id).catch(() => null);

	return {
		email: locals.user.email,
		emailVerified: locals.user.emailVerified,
		twitchConnection: twitchConnection?.status === 'unavailable' ? null : twitchConnection,
		widgetTokens: { [REQUEST_COUNTER_WIDGET]: widgetKey?.token ?? null }
	};
};
