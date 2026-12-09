import { connectDonationAlerts } from '@server/services/donation-alerts';
import { isValidOAuthState } from '@server/services/donation-alerts/crypto';
import { refreshDonationAlertsForUser } from '@server/services/donation-alerts/presence';

import type { RequestHandler } from './$types';

function authorizationResponse(result: 'connected' | 'denied' | 'error', status = 200) {
	return new Response(
		`<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>DonationAlerts</title></head><body><p>Можете закрыть это окно.</p><script>const channel = new BroadcastChannel('donation-alerts-auth'); channel.postMessage({ type: 'donation-alerts-auth', result: '${result}' }); channel.close(); window.close();</script></body></html>`,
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
	const cookie = cookies.get('sq_da_state');

	cookies.delete('sq_da_state', { path: '/api/donation-alerts/callback' });

	if (!state || !cookie || !isValidOAuthState(state, cookie, locals.session.id)) {
		return authorizationResponse('error', 400);
	}

	const code = url.searchParams.get('code');

	if (!code) return authorizationResponse('denied');

	try {
		await connectDonationAlerts(locals.session.userId, code);
		refreshDonationAlertsForUser(locals.session.userId);
	} catch {
		return authorizationResponse('error');
	}

	return authorizationResponse('connected');
};
