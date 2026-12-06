import type {
	emailVerifyTokensTable,
	passwordResetTokens,
	queuesTable,
	requestsTable,
	sessionsTable,
	usersDataTable,
	usersTable,
	widgetKeysTable
} from './schema';
import type { db } from './index';

export type TDatabaseTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type TUser = typeof usersTable.$inferSelect;
export type TUserData = typeof usersDataTable.$inferSelect &
	Pick<typeof usersTable.$inferSelect, 'email' | 'emailVerified'>;
export type TSession = typeof sessionsTable.$inferSelect;
export type TEmailVerifyToken = typeof emailVerifyTokensTable.$inferSelect;
export type TPasswordResetToken = typeof passwordResetTokens.$inferSelect;
export type TQueue = typeof queuesTable.$inferSelect;
export type TRequest = typeof requestsTable.$inferSelect;

export type TWidgetKey = typeof widgetKeysTable.$inferSelect;
