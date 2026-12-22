import type { db } from './index';
import type {
	donationAlertsAccountsTable,
	donationAlertsDonationsTable,
	emailVerifyTokensTable,
	passwordResetTokens,
	queuesTable,
	requestsTable,
	sessionsTable,
	twitchAccountsTable,
	usersDataTable,
	usersTable,
	widgetKeysTable
} from './schema';

export type TDatabaseTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type TUser = typeof usersTable.$inferSelect;
export type TUserData = typeof usersDataTable.$inferSelect &
	Pick<typeof usersTable.$inferSelect, 'email' | 'emailVerified' | 'isAdmin'>;
export type TSession = typeof sessionsTable.$inferSelect;
export type TEmailVerifyToken = typeof emailVerifyTokensTable.$inferSelect;
export type TPasswordResetToken = typeof passwordResetTokens.$inferSelect;
export type TQueue = typeof queuesTable.$inferSelect;
export type TRequest = typeof requestsTable.$inferSelect;

export type TWidgetKey = typeof widgetKeysTable.$inferSelect;
export type TTwitchAccount = typeof twitchAccountsTable.$inferSelect;
export type TDonationAlertsAccount = typeof donationAlertsAccountsTable.$inferSelect;
export type TDonationAlertsDonation = typeof donationAlertsDonationsTable.$inferSelect;
