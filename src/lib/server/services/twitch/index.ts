import { db } from '@db';
import {
	deleteTwitchAccount,
	getTwitchAccount,
	saveTwitchAccount,
	updateTwitchAccount
} from '@db/actions/twitch';
import { getUserByID } from '@db/actions/user';
import { refreshSourceForUser } from '@server/services/sources';

import {
	exchangeTwitchCode,
	getTwitchCustomRewards,
	sendTwitchChatMessage,
	TwitchApiError,
	validateTwitchToken
} from './api';
import { isTwitchAccessRevoked, runTwitchOperation, validateTwitchConnection } from './connection';
import { decryptTwitchToken, encryptTwitchToken } from './crypto';
import { twitchMessageSchema } from './validation';

export async function connectTwitch(userId: number, code: string) {
	return runTwitchOperation(userId, async () => {
		const tokens = await exchangeTwitchCode(code);
		const identity = await validateTwitchToken(tokens.accessToken);

		await db.transaction(async (transaction) => {
			const user = await getUserByID(userId, transaction, true);

			if (!user) throw new Error('Пользователь не найден');

			const account = await getTwitchAccount(userId, transaction);

			await saveTwitchAccount(
				{
					userId,
					accountId: identity.id,
					accountName: identity.name,
					accessToken: encryptTwitchToken(tokens.accessToken),
					refreshToken: encryptTwitchToken(tokens.refreshToken),
					expiresAt: tokens.expiresAt,
					accessRevoked: false,
					trackedRewardIds: account?.accountId === identity.id ? account.trackedRewardIds : []
				},
				transaction
			);
		});
	});
}

export async function disconnectTwitch(userId: number) {
	return runTwitchOperation(userId, () =>
		db.transaction(async (transaction) => {
			await getUserByID(userId, transaction, true);
			await deleteTwitchAccount(userId, transaction);
		})
	);
}

export async function getTwitchConnection(userId: number) {
	return runTwitchOperation(userId, async () => {
		const user = await getUserByID(userId);

		if (!user) return { status: 'disconnected' as const };

		const account = await getTwitchAccount(userId);

		if (!account) return { status: 'disconnected' as const };
		if (account.accessRevoked) return { status: 'revoked' as const, name: account.accountName };

		const accessToken = decryptTwitchToken(account.accessToken);

		try {
			const { identity } = await validateTwitchConnection(account, accessToken);

			return { status: 'connected' as const, name: identity.name };
		} catch (error) {
			if (isTwitchAccessRevoked(error)) {
				await updateTwitchAccount(userId, { accessRevoked: true });
				refreshSourceForUser(userId, 'twitch');

				return { status: 'revoked' as const, name: account.accountName };
			}

			return { status: 'unavailable' as const };
		}
	});
}

export async function getTwitchAccountDetails(userId: number) {
	return runTwitchOperation(userId, async () => {
		const account = await getTwitchAccount(userId);

		if (!account) return { status: 'disconnected' as const };
		if (account.accessRevoked) return { status: 'revoked' as const, name: account.accountName };

		let accessToken: string;
		let name: string;

		try {
			const validated = await validateTwitchConnection(
				account,
				decryptTwitchToken(account.accessToken)
			);

			accessToken = validated.accessToken;
			name = validated.identity.name;
		} catch (error) {
			if (isTwitchAccessRevoked(error)) {
				await updateTwitchAccount(userId, { accessRevoked: true });
				refreshSourceForUser(userId, 'twitch');

				return { status: 'revoked' as const, name: account.accountName };
			}

			return { status: 'unavailable' as const };
		}

		try {
			const rewards = await getTwitchCustomRewards(accessToken, account.accountId);

			return {
				status: 'connected' as const,
				name,
				rewards,
				trackedRewardIds: account.trackedRewardIds
			};
		} catch (error) {
			if (isTwitchAccessRevoked(error)) {
				await updateTwitchAccount(userId, { accessRevoked: true });
				refreshSourceForUser(userId, 'twitch');
				return { status: 'revoked' as const, name };
			}

			return {
				status: 'connected' as const,
				name,
				rewards: [],
				trackedRewardIds: account.trackedRewardIds
			};
		}
	});
}

export async function sendTwitchMessage(userId: number, text: string) {
	return runTwitchOperation(userId, async () => {
		const account = await getTwitchAccount(userId);

		if (!account) return { status: 'disconnected' as const };
		if (account.accessRevoked) return { status: 'revoked' as const };

		const parsed = twitchMessageSchema.safeParse(text);

		if (!parsed.success) {
			return { status: 'invalid' as const, reason: parsed.error.issues[0].message };
		}

		let accessToken: string;

		try {
			({ accessToken } = await validateTwitchConnection(
				account,
				decryptTwitchToken(account.accessToken)
			));
		} catch (error) {
			if (isTwitchAccessRevoked(error)) {
				await updateTwitchAccount(userId, { accessRevoked: true });
				refreshSourceForUser(userId, 'twitch');
				return { status: 'revoked' as const };
			}

			return { status: 'unavailable' as const };
		}

		try {
			const result = await sendTwitchChatMessage(accessToken, account.accountId, parsed.data);

			if (!result.is_sent) {
				return {
					status: 'rejected' as const,
					reason: result.drop_reason?.message ?? 'Twitch отклонил сообщение',
					code: result.drop_reason?.code
				};
			}

			return { status: 'sent' as const, messageId: result.message_id };
		} catch (error) {
			if (error instanceof TwitchApiError) {
				if (error.status === 429) return { status: 'rate-limited' as const };
				if (error.status < 500) {
					return {
						status: 'rejected' as const,
						reason: error.detail ?? 'Twitch отклонил сообщение'
					};
				}
			}
			return { status: 'unknown' as const };
		}
	});
}
