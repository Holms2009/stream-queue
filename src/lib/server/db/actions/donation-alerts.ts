import { and, eq } from 'drizzle-orm';

import { db } from '@db';
import { donationAlertsAccountsTable, donationAlertsDonationsTable } from '@db/schema';
import type {
	TDatabaseTransaction,
	TDonationAlertsAccount,
	TDonationAlertsDonation
} from '@db/types';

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

export async function getDonationAlertsDonations(
	userId: number
): Promise<TDonationAlertsDonation[]> {
	return db
		.select()
		.from(donationAlertsDonationsTable)
		.where(
			and(
				eq(donationAlertsDonationsTable.userId, userId),
				eq(donationAlertsDonationsTable.isDeleted, false)
			)
		);
}

export async function getDonationAlertsDonation(userId: number, donationId: number) {
	const [donation] = await db
		.select()
		.from(donationAlertsDonationsTable)
		.where(
			and(
				eq(donationAlertsDonationsTable.userId, userId),
				eq(donationAlertsDonationsTable.id, donationId),
				eq(donationAlertsDonationsTable.isDeleted, false)
			)
		);

	return donation ?? null;
}

export async function updateDonationAlertsDonation(
	userId: number,
	donationId: number,
	fields: Partial<Pick<TDonationAlertsDonation, 'isNew' | 'isDeleted'>>,
	transaction?: TDatabaseTransaction
) {
	const [updated] = await (transaction ?? db)
		.update(donationAlertsDonationsTable)
		.set(fields)
		.where(
			and(
				eq(donationAlertsDonationsTable.userId, userId),
				eq(donationAlertsDonationsTable.id, donationId),
				eq(donationAlertsDonationsTable.isDeleted, false)
			)
		)
		.returning({ id: donationAlertsDonationsTable.id });

	return Boolean(updated);
}

export async function insertDonationAlertsDonation(
	donation: typeof donationAlertsDonationsTable.$inferInsert,
	transaction?: TDatabaseTransaction
): Promise<TDonationAlertsDonation | null> {
	const [inserted] = await (transaction ?? db)
		.insert(donationAlertsDonationsTable)
		.values(donation)
		.onConflictDoNothing({
			target: [donationAlertsDonationsTable.userId, donationAlertsDonationsTable.donationId]
		})
		.returning();

	return inserted ?? null;
}
