import { z } from 'zod';

export const oauth2TokensSchema = z.object({
	access_token: z.string().min(1),
	refresh_token: z.string().min(1),
	expires_in: z.number().positive(),
	expires_at: z.date()
});

export const oauth2HttpErrorSchema = z.object({
	isBoom: z.literal(true),
	output: z.object({ statusCode: z.number() }),
	data: z.object({ isResponseError: z.literal(true), payload: z.unknown() })
});
