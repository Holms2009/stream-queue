import { z } from 'zod';

import { chatMessageTextSchema } from '@utils/chat/validation';

export const twitchTokensSchema = z.object({
	access_token: z.string().min(1),
	refresh_token: z.string().min(1),
	expires_in: z.number().positive()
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
