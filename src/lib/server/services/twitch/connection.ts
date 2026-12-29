import { updateTwitchAccount } from '@db/actions/twitch';
import type { TTwitchAccount } from '@db/types';
import { OAuth2Error } from '@server/services/oauth2';

import { refreshTwitchTokens, TwitchApiError, validateTwitchToken } from './api';
import { decryptTwitchToken, encryptTwitchToken } from './crypto';
import { twitchErrorResponseSchema } from './validation';

const operations = new Map<number, Promise<unknown>>();

export async function runTwitchOperation<T>(
	userId: number,
	operation: () => Promise<T>
): Promise<T> {
	const previous = operations.get(userId) ?? Promise.resolve();
	const current = previous.catch(() => undefined).then(operation);
	operations.set(userId, current);

	try {
		return await current;
	} finally {
		if (operations.get(userId) === current) operations.delete(userId);
	}
}

export async function validateTwitchConnection(account: TTwitchAccount, accessToken: string) {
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

export function isTwitchAccessRevoked(error: unknown) {
	if (error instanceof OAuth2Error) {
		const data = twitchErrorResponseSchema.safeParse(error.data).data;

		return (
			error.status === 401 ||
			(error.status === 400 && data?.message.toLowerCase().includes('invalid refresh token'))
		);
	}

	return (
		error instanceof TwitchApiError &&
		error.operation === 'validate' &&
		(error.status === 401 || error.status === 403)
	);
}
