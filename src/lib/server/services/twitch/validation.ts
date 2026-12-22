import { z } from 'zod';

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
