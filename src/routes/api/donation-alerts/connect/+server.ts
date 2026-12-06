import { randomBytes } from 'node:crypto';
import { redirect } from '@sveltejs/kit';

import { getDonationAlertsAuthorizationUrl } from '@server/services/donation-alerts/api';
import { getOAuthStateCookie } from '@server/services/donation-alerts/crypto';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, cookies }) => {
	if (!locals.session) return new Response(null, { status: 401 });

	const state = randomBytes(32).toString('base64url');
	const url = getDonationAlertsAuthorizationUrl(state);

	cookies.set('sq_da_state', getOAuthStateCookie(state, locals.session.id), {
		path: '/api/donation-alerts/callback',
		httpOnly: true,
		secure: import.meta.env.PROD,
		sameSite: 'lax',
		maxAge: 600
	});

	redirect(303, url, { external: ['https://www.donationalerts.com'] });
};
