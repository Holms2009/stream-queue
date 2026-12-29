import { getTwitchAccount, updateTwitchAccount } from '@db/actions/twitch';
import type { TwitchRewardsState } from '@utils/twitch/types';

import { getTwitchCustomRewards, TwitchApiError } from './api';
import { isTwitchAccessRevoked, runTwitchOperation, validateTwitchConnection } from './connection';
import { decryptTwitchToken } from './crypto';

async function loadTwitchRewards(userId: number) {
	const account = await getTwitchAccount(userId);
	if (!account) return { status: 'disconnected' as const };
	if (account.accessRevoked) return { status: 'revoked' as const };

	try {
		const { accessToken } = await validateTwitchConnection(
			account,
			decryptTwitchToken(account.accessToken)
		);
		const rewards = await getTwitchCustomRewards(accessToken, account.accountId);

		return { status: 'ready' as const, account, rewards };
	} catch (error) {
		if (isTwitchAccessRevoked(error)) {
			await updateTwitchAccount(userId, { accessRevoked: true });
			return { status: 'revoked' as const };
		}
		if (error instanceof TwitchApiError && error.status === 403) {
			if (error.operation === 'rewards') return { status: 'unsupported' as const };
		}

		return { status: 'unavailable' as const };
	}
}

export async function saveTwitchRewards(
	userId: number,
	trackedRewardIds: string[]
): Promise<TwitchRewardsState> {
	return runTwitchOperation(userId, async () => {
		const result = await loadTwitchRewards(userId);
		if (result.status !== 'ready') return result;

		const availableIds = new Set(result.rewards.map(({ id }) => id));
		if (trackedRewardIds.some((id) => !availableIds.has(id))) {
			return { status: 'invalid', error: 'Выбранная награда недоступна в подключённом канале' };
		}

		trackedRewardIds = [...new Set(trackedRewardIds)];
		await updateTwitchAccount(userId, { trackedRewardIds });

		return { status: 'ready', rewards: result.rewards, trackedRewardIds };
	});
}
