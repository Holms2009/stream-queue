import { defineEnvVars } from '@sveltejs/kit/env';
import { z } from 'zod';

export const variables = defineEnvVars({
	PORT: {},
	NODE_ENV: {},
	DATABASE_URL: { description: 'The database connection string.' },
	RESEND_API_KEY: {},
	EMAIL_FROM: {},
	DONATION_ALERTS_CLIENT_ID: { schema: z.string().optional() },
	DONATION_ALERTS_CLIENT_SECRET: { schema: z.string().optional() },
	DONATION_ALERTS_REDIRECT_URI: { schema: z.string().optional() },
	DONATION_ALERTS_ENCRYPTION_KEY: { schema: z.string().optional() },
	TWITCH_CLIENT_ID: { schema: z.string().optional() },
	TWITCH_CLIENT_SECRET: { schema: z.string().optional() },
	TWITCH_REDIRECT_URI: { schema: z.string().optional() },
	TWITCH_ENCRYPTION_KEY: { schema: z.string().optional() }
});
