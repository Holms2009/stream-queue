import { getTwitchAccount, updateTwitchAccount } from '@db/actions/twitch';
import type { TTwitchAccount } from '@db/types';

import type { TSourceContext } from '../sources/types';
import { subscribeToTwitchRedemptions, TwitchApiError } from './api';
import { isTwitchAccessRevoked, runTwitchOperation, validateTwitchConnection } from './connection';
import { decryptTwitchToken } from './crypto';
import { startTwitchEventSub } from './eventsub';

const seen = new Map<string, number>();

async function withAccount<T>(
	userId: number,
	accountId: string | null,
	signal: AbortSignal,
	operation: (account: TTwitchAccount) => Promise<T>
) {
	return runTwitchOperation(userId, async () => {
		const account = await getTwitchAccount(userId);

		if (
			signal.aborted ||
			!account ||
			account.accessRevoked ||
			!account.trackedRewardIds.length ||
			(accountId !== null && account.accountId !== accountId)
		) {
			return null;
		}

		try {
			return await operation(account);
		} catch (error) {
			if (!signal.aborted && isTwitchAccessRevoked(error)) {
				await updateTwitchAccount(userId, { accessRevoked: true });
			}

			throw error;
		}
	});
}

export async function startTwitchSource(userId: number, context: TSourceContext) {
	const { signal, emit, onError } = context;
	const accountId = await withAccount(userId, null, signal, async (account) => {
		await validateTwitchConnection(account, decryptTwitchToken(account.accessToken));
		return account.accountId;
	});

	if (!accountId || signal.aborted) return null;

	const stop = await startTwitchEventSub({
		signal,
		onError,
		subscribe: async (sessionId) => {
			const subscribed = await withAccount(userId, accountId, signal, async (account) => {
				const accessToken = decryptTwitchToken(account.accessToken);

				try {
					await subscribeToTwitchRedemptions(accessToken, accountId, sessionId, signal);
				} catch (error) {
					if (!(error instanceof TwitchApiError) || error.status !== 401) throw error;

					const validated = await validateTwitchConnection(account, accessToken);

					if (!signal.aborted) {
						await subscribeToTwitchRedemptions(validated.accessToken, accountId, sessionId, signal);
					}
				}

				return true;
			});
			if (!subscribed) throw new Error('Подключение Twitch изменилось');
		},
		onRedemption: async (event) => {
			await withAccount(userId, accountId, signal, async (account) => {
				if (
					event.broadcaster_user_id !== accountId ||
					!account.trackedRewardIds.includes(event.reward.id)
				) {
					return;
				}

				const now = Date.now();

				for (const [key, time] of seen) {
					if (time > now - 600000 && seen.size < 10000) break;
					seen.delete(key);
				}

				const key = `${userId}:${accountId}:${event.id}`;

				if (seen.has(key) || signal.aborted) return;

				emit('twitch:redemption', event);
				seen.set(key, now);
			});
		},
		onRevocation: async (subscription) => {
			if (subscription.condition.broadcaster_user_id !== accountId) return false;

			return Boolean(
				await withAccount(userId, accountId, signal, async () => {
					if (
						subscription.status === 'authorization_revoked' ||
						subscription.status === 'user_removed'
					) {
						await updateTwitchAccount(userId, { accessRevoked: true });
					}

					return true;
				})
			);
		}
	});

	if (!stop) return null;

	return {
		stop,
		refresh: async () => Boolean(await withAccount(userId, accountId, signal, async () => true))
	};
}
