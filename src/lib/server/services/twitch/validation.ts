import { z } from 'zod';

import { chatMessageTextSchema } from '@utils/chat/validation';
import { twitchRewardSchema } from '@utils/twitch/validation';

export const twitchRewardsResponseSchema = z.object({ data: z.array(twitchRewardSchema) });

export const twitchErrorResponseSchema = z.object({ message: z.string() });

export const twitchRedemptionSchema = z.looseObject({
	id: z.string().min(1),
	broadcaster_user_id: z.string().min(1),
	user_id: z.string().min(1),
	user_login: z.string(),
	user_name: z.string(),
	user_input: z.string(),
	redeemed_at: z.iso.datetime(),
	reward: z.looseObject({
		id: z.string().min(1),
		title: z.string(),
		cost: z.number().int().nonnegative()
	})
});

export const twitchRevocationSchema = z.object({
	payload: z.object({
		subscription: z.object({
			type: z.literal('channel.channel_points_custom_reward_redemption.add'),
			status: z.string(),
			condition: z.object({ broadcaster_user_id: z.string().min(1) })
		})
	})
});

export const twitchTokenValidationSchema = z.object({
	client_id: z.string().min(1),
	user_id: z.string().min(1),
	login: z.string().min(1),
	scopes: z.array(z.string()),
	expires_in: z.number().nonnegative()
});

export const twitchMessageSchema = chatMessageTextSchema.max(
	500,
	'Сообщение не должно превышать 500 символов'
);

export const twitchChatMessageResponseSchema = z.object({
	data: z
		.array(
			z.discriminatedUnion('is_sent', [
				z.object({
					message_id: z.string().min(1),
					is_sent: z.literal(true),
					drop_reason: z.null()
				}),
				z.object({
					message_id: z.string(),
					is_sent: z.literal(false),
					drop_reason: z.object({ code: z.string(), message: z.string() }).nullable()
				})
			])
		)
		.length(1)
});
