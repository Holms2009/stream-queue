import { randomBytes } from 'node:crypto';
import { redirect } from '@sveltejs/kit';

import { getTwitchAuthorizationUrl } from '@server/services/twitch/api';
import { getOAuthStateCookie } from '@server/services/twitch/crypto';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, cookies }) => {
	if (!locals.session) return new Response(null, { status: 401 });

	const state = randomBytes(32).toString('base64url');
	const url = getTwitchAuthorizationUrl(state);

	cookies.set('sq_twitch_state', getOAuthStateCookie(state, locals.session.id), {
		path: '/api/twitch/callback',
		httpOnly: true,
		secure: import.meta.env.PROD,
		sameSite: 'lax',
		maxAge: 600
	});

	redirect(303, url, { external: ['https://id.twitch.tv'] });
};
