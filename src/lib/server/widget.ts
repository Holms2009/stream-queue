import { randomBytes } from 'node:crypto';

import { db } from '@db';
import { getLatestQueueWithRequests } from '@db/actions/queue';
import { getUserByID } from '@db/actions/user';
import {
	getWidgetKey,
	getWidgetKeyByToken,
	insertWidgetKey,
	updateWidgetKey
} from '@db/actions/widget';
import { REQUEST_COUNTER_WIDGET } from '@utils/widget/validation';

export async function issueWidgetKey(userId: number, widgetType: string) {
	const token = randomBytes(32).toString('hex');

	await db.transaction(async (transaction) => {
		await getUserByID(userId, transaction, true);

		const existing = await getWidgetKey(userId, widgetType, transaction);

		if (existing) {
			await updateWidgetKey(userId, widgetType, token, transaction);
		} else {
			await insertWidgetKey(userId, widgetType, token, transaction);
		}
	});

	return token;
}

export async function getWidgetRequests(token: string) {
	const key = await getWidgetKeyByToken(token, REQUEST_COUNTER_WIDGET);

	if (!key) return null;

	const queue = await getLatestQueueWithRequests(key.userId);

	return queue?.requests ?? [];
}
