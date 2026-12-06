import { eq } from 'drizzle-orm';

import { db } from '@db';
import { donationAlertsAccountsTable } from '@db/schema';
import type { TDatabaseTransaction, TDonationAlertsAccount } from '@db/types';

export async function getDonationAlertsAccount(
	userId: number,
	transaction?: TDatabaseTransaction
): Promise<TDonationAlertsAccount | null> {
	const [account] = await (transaction ?? db)
		.select()
		.from(donationAlertsAccountsTable)
		.where(eq(donationAlertsAccountsTable.userId, userId))
		.limit(1);

	return account ?? null;
}

export async function insertDonationAlertsAccount(
	account: typeof donationAlertsAccountsTable.$inferInsert,
	transaction: TDatabaseTransaction
) {
	await transaction.insert(donationAlertsAccountsTable).values(account);
}

export async function updateDonationAlertsAccount(
	userId: number,
	fields: Partial<Omit<TDonationAlertsAccount, 'id' | 'userId'>>,
	transaction: TDatabaseTransaction
) {
	await transaction
		.update(donationAlertsAccountsTable)
		.set(fields)
		.where(eq(donationAlertsAccountsTable.userId, userId));
}

export async function deleteDonationAlertsAccount(
	userId: number,
	transaction: TDatabaseTransaction
) {
	await transaction
		.delete(donationAlertsAccountsTable)
		.where(eq(donationAlertsAccountsTable.userId, userId));
}
