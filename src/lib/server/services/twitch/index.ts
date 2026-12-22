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
	TwitchApiError,
	validateTwitchToken
} from './api';
import { decryptTwitchToken, encryptTwitchToken } from './crypto';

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
		identity = await validateTwitchToken(tokens.accessToken);
	}

	if (identity.id !== account.accountId) throw new TwitchApiError(401, 'validate');
	if (identity.name !== account.accountName) {
		await updateTwitchAccount(account.userId, { accountName: identity.name });
	}

	return identity;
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
			const identity = await validateTwitchConnection(account, accessToken);

			return { status: 'connected' as const, name: identity.name };
		} catch (error) {
			const invalidRefresh =
				error instanceof TwitchApiError &&
				error.operation === 'token' &&
				(error.status === 401 ||
					(error.status === 400 && error.detail?.toLowerCase().includes('invalid refresh token')));

			const invalidAccess =
				error instanceof TwitchApiError && error.operation === 'validate' && error.status === 401;

			if (invalidRefresh || invalidAccess) {
				await updateTwitchAccount(userId, { accessRevoked: true });

				return { status: 'revoked' as const, name: account.accountName };
			}

			return { status: 'unavailable' as const };
		}
	});
}
