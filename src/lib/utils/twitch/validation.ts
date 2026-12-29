import { z } from 'zod';

export const twitchRewardSchema = z.looseObject({
	id: z.string().min(1),
	title: z.string(),
	cost: z.number().int().nonnegative()
});

export const twitchRewardSelectionSchema = z.object({
	trackedRewardIds: z.array(z.string().min(1))
});
