import { refreshSourceForUser } from '@server/services/sources';
import { connectTwitch } from '@server/services/twitch';
import { isValidOAuthState } from '@server/services/twitch/crypto';

import type { RequestHandler } from './$types';

function authorizationResponse(result: 'connected' | 'denied' | 'error', status = 200) {
	return new Response(
		`<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Twitch</title></head><body><p>Можете закрыть это окно.</p><script>const channel = new BroadcastChannel('twitch-auth'); channel.postMessage({ type: 'twitch-auth', result: '${result}' }); channel.close(); window.close();</script></body></html>`,
		{
			status,
			headers: {
				'Content-Type': 'text/html; charset=utf-8',
				'Cache-Control': 'no-store',
				'Content-Security-Policy':
					"default-src 'none'; script-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"
			}
		}
	);
}

export const GET: RequestHandler = async ({ locals, cookies, url }) => {
	if (!locals.session) return new Response(null, { status: 401 });

	const state = url.searchParams.get('state');
	const cookie = cookies.get('sq_twitch_state');

	cookies.delete('sq_twitch_state', { path: '/api/twitch/callback' });

	if (!state || !cookie || !isValidOAuthState(state, cookie, locals.session.id)) {
		return authorizationResponse('error', 400);
	}

	const code = url.searchParams.get('code');

	if (!code) return authorizationResponse('denied');

	try {
		await connectTwitch(locals.session.userId, code);
		refreshSourceForUser(locals.session.userId, 'twitch');

		return authorizationResponse('connected');
	} catch {
		return authorizationResponse('error', 502);
	}
};
