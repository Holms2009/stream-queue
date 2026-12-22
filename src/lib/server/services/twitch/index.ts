import { db } from '@db';
import {
	deleteTwitchAccount,
	getTwitchAccount,
	saveTwitchAccount,
	updateTwitchAccount
} from '@db/actions/twitch';
import { getUserByID } from '@db/actions/user';
import type { TTwitchAccount } from '@db/types';

import {
	exchangeTwitchCode,
	refreshTwitchTokens,
	sendTwitchChatMessage,
	TwitchApiError,
	validateTwitchToken
} from './api';
import { decryptTwitchToken, encryptTwitchToken } from './crypto';
import { twitchMessageSchema } from './validation';

const operations = new Map<number, Promise<unknown>>();

async function runTwitchOperation<T>(userId: number, operation: () => Promise<T>): Promise<T> {
	const previous = operations.get(userId) ?? Promise.resolve();
	const current = previous.catch(() => undefined).then(operation);
	operations.set(userId, current);

	try {
		return await current;
	} finally {
		if (operations.get(userId) === current) operations.delete(userId);
	}
}

export async function connectTwitch(userId: number, code: string) {
	return runTwitchOperation(userId, async () => {
		const tokens = await exchangeTwitchCode(code);
		const identity = await validateTwitchToken(tokens.accessToken);

		await db.transaction(async (transaction) => {
			const user = await getUserByID(userId, transaction, true);
			if (!user) throw new Error('Пользователь не найден');
			await saveTwitchAccount(
				{
					userId,
					accountId: identity.id,
					accountName: identity.name,
					accessToken: encryptTwitchToken(tokens.accessToken),
					refreshToken: encryptTwitchToken(tokens.refreshToken),
					expiresAt: tokens.expiresAt,
					accessRevoked: false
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

async function validateTwitchConnection(account: TTwitchAccount, accessToken: string) {
	let identity;

	try {
		identity = await validateTwitchToken(accessToken);
	} catch (error) {
		if (
			!(error instanceof TwitchApiError) ||
			error.operation !== 'validate' ||
			error.status !== 401
		) {
			throw error;
		}

		const tokens = await refreshTwitchTokens(decryptTwitchToken(account.refreshToken));

		await updateTwitchAccount(account.userId, {
			accessToken: encryptTwitchToken(tokens.accessToken),
			refreshToken: encryptTwitchToken(tokens.refreshToken),
			expiresAt: tokens.expiresAt
		});
		accessToken = tokens.accessToken;
		identity = await validateTwitchToken(accessToken);
	}

	if (identity.id !== account.accountId) throw new TwitchApiError(401, 'validate');
	if (identity.name !== account.accountName) {
		await updateTwitchAccount(account.userId, { accountName: identity.name });
	}

	return { identity, accessToken };
}

function isTwitchAccessRevoked(error: unknown) {
	if (!(error instanceof TwitchApiError)) return false;
	if (error.operation === 'validate') return error.status === 401;

	return (
		error.operation === 'token' &&
		(error.status === 401 ||
			(error.status === 400 && error.detail?.toLowerCase().includes('invalid refresh token')))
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

				return { status: 'revoked' as const, name: account.accountName };
			}

			return { status: 'unavailable' as const };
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
