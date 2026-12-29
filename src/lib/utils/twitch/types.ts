import type { z } from 'zod';

import type { twitchRewardSchema } from './validation';

export type TwitchReward = z.infer<typeof twitchRewardSchema>;

export type TwitchRewardsData = { rewards: TwitchReward[]; trackedRewardIds: string[] };

export type TwitchConnection =
	| { status: 'disconnected' }
	| { status: 'revoked'; name: string }
	| { status: 'connected'; name: string; rewards: TwitchReward[]; trackedRewardIds: string[] };

export type TwitchRewardsState =
	| ({ status: 'ready' } & TwitchRewardsData)
	| { status: 'disconnected' | 'revoked' | 'unsupported' | 'unavailable' }
	| { status: 'invalid'; error: string };
