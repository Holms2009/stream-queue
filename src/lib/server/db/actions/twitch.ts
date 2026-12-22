import { eq } from 'drizzle-orm';

import { db } from '@db';
import { twitchAccountsTable } from '@db/schema';
import type { TDatabaseTransaction, TTwitchAccount } from '@db/types';

export async function getTwitchAccount(
	userId: number,
	transaction?: TDatabaseTransaction
): Promise<TTwitchAccount | null> {
	const [account] = await (transaction ?? db)
		.select()
		.from(twitchAccountsTable)
		.where(eq(twitchAccountsTable.userId, userId))
		.limit(1);

	return account ?? null;
}

export async function getTwitchAccountUserIds() {
	return db
		.select({ userId: twitchAccountsTable.userId })
		.from(twitchAccountsTable)
		.where(eq(twitchAccountsTable.accessRevoked, false));
}

export async function saveTwitchAccount(
	account: typeof twitchAccountsTable.$inferInsert,
	transaction: TDatabaseTransaction
) {
	await transaction
		.insert(twitchAccountsTable)
		.values(account)
		.onConflictDoUpdate({ target: twitchAccountsTable.userId, set: account });
}

export async function updateTwitchAccount(
	userId: number,
	fields: Partial<Omit<TTwitchAccount, 'id' | 'userId'>>,
	transaction?: TDatabaseTransaction
) {
	await (transaction ?? db)
		.update(twitchAccountsTable)
		.set(fields)
		.where(eq(twitchAccountsTable.userId, userId));
}

export async function deleteTwitchAccount(userId: number, transaction: TDatabaseTransaction) {
	await transaction.delete(twitchAccountsTable).where(eq(twitchAccountsTable.userId, userId));
}
