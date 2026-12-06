import { and, eq } from 'drizzle-orm';

import { db } from '@db';
import { widgetKeysTable } from '@db/schema';
import type { TDatabaseTransaction } from '@db/types';

export async function getWidgetKey(
	userId: number,
	widgetType: string,
	transaction?: TDatabaseTransaction
) {
	const [key] = await (transaction ?? db)
		.select()
		.from(widgetKeysTable)
		.where(and(eq(widgetKeysTable.userId, userId), eq(widgetKeysTable.widgetType, widgetType)))
		.limit(1);

	return key ?? null;
}

export async function getWidgetKeyByToken(token: string, widgetType: string) {
	const [key] = await db
		.select()
		.from(widgetKeysTable)
		.where(and(eq(widgetKeysTable.token, token), eq(widgetKeysTable.widgetType, widgetType)))
		.limit(1);

	return key ?? null;
}

export async function insertWidgetKey(
	userId: number,
	widgetType: string,
	token: string,
	transaction: TDatabaseTransaction
) {
	await transaction.insert(widgetKeysTable).values({ userId, widgetType, token });
}

export async function updateWidgetKey(
	userId: number,
	widgetType: string,
	token: string,
	transaction: TDatabaseTransaction
) {
	await transaction
		.update(widgetKeysTable)
		.set({ token })
		.where(and(eq(widgetKeysTable.userId, userId), eq(widgetKeysTable.widgetType, widgetType)));
}
