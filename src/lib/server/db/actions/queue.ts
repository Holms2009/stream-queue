import { and, asc, desc, eq, getTableColumns } from 'drizzle-orm';

import { db } from '@db';
import { queuesTable, requestsTable } from '@db/schema';
import type { TDatabaseTransaction, TQueue } from '@db/types';

export async function addQueue(userId: number, transaction?: TDatabaseTransaction) {
	const [queue] = await (transaction ?? db).insert(queuesTable).values({ userId }).returning();
	return queue ?? null;
}

export async function getQueue(
	userId: number,
	queueId: number,
	transaction?: TDatabaseTransaction,
	forUpdate = false
): Promise<typeof queuesTable.$inferSelect | null> {
	const query = (transaction ?? db)
		.select()
		.from(queuesTable)
		.where(and(eq(queuesTable.id, queueId), eq(queuesTable.userId, userId)));

	const [queue] = await (forUpdate ? query.for('update') : query);

	return queue ?? null;
}

export async function getLatestQueue(userId: number, transaction?: TDatabaseTransaction) {
	const [queue] = await (transaction ?? db)
		.select()
		.from(queuesTable)
		.where(eq(queuesTable.userId, userId))
		.orderBy(desc(queuesTable.createdAt), desc(queuesTable.id))
		.limit(1);

	return queue ?? null;
}

export async function getQueueRequests(
	userId: number,
	queueId: number,
	transaction?: TDatabaseTransaction
) {
	return await (transaction ?? db)
		.select(getTableColumns(requestsTable))
		.from(requestsTable)
		.innerJoin(queuesTable, eq(requestsTable.queueId, queuesTable.id))
		.where(and(eq(queuesTable.id, queueId), eq(queuesTable.userId, userId)))
		.orderBy(asc(requestsTable.position), asc(requestsTable.id));
}

export async function updateQueue(
	userId: number,
	queueId: number,
	fields: Partial<Omit<TQueue, 'id' | 'userId' | 'createdAt'>>,
	transaction?: TDatabaseTransaction
) {
	const [queue] = await (transaction ?? db)
		.update(queuesTable)
		.set(fields)
		.where(and(eq(queuesTable.id, queueId), eq(queuesTable.userId, userId)))
		.returning();

	return queue ?? null;
}

export async function getQueueByPublicId(publicId: string) {
	const [queue] = await db.select().from(queuesTable).where(eq(queuesTable.publicId, publicId));

	return queue ?? null;
}
