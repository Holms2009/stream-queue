import {
	DONATION_ALERTS_CLIENT_ID,
	DONATION_ALERTS_CLIENT_SECRET,
	DONATION_ALERTS_REDIRECT_URI
} from '$app/env/private';

const BASE_URL = 'https://www.donationalerts.com';
const SCOPES = 'oauth-user-show oauth-donation-index oauth-donation-subscribe';

type Tokens = { accessToken: string; refreshToken: string; expiresAt: Date };

export class DonationAlertsError extends Error {
	constructor(
		public status: number,
		public code?: string,
		public operation?: 'token' | 'profile'
	) {
		super('Ошибка запроса к DonationAlerts');
	}
}

function getOAuthConfig() {
	if (
		!DONATION_ALERTS_CLIENT_ID ||
		!DONATION_ALERTS_CLIENT_SECRET ||
		!DONATION_ALERTS_REDIRECT_URI
	) {
		throw new Error('Не настроено подключение DonationAlerts');
	}

	return {
		clientId: DONATION_ALERTS_CLIENT_ID,
		clientSecret: DONATION_ALERTS_CLIENT_SECRET,
		redirectUri: DONATION_ALERTS_REDIRECT_URI
	};
}

export function getDonationAlertsAuthorizationUrl(state: string) {
	const { clientId, redirectUri } = getOAuthConfig();
	const url = new URL('/oauth/authorize', BASE_URL);

	url.search = new URLSearchParams({
		client_id: clientId,
		redirect_uri: redirectUri,
		response_type: 'code',
		scope: SCOPES,
		state
	}).toString();

	return url.href;
}

async function requestTokens(
	params: Record<string, string>,
	oldRefreshToken?: string
): Promise<Tokens> {
	const { clientId, clientSecret } = getOAuthConfig();
	const response = await fetch(new URL('/oauth/token', BASE_URL), {
		method: 'POST',
		headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({ ...params, client_id: clientId, client_secret: clientSecret }),
		signal: AbortSignal.timeout(10000),
		redirect: 'error'
	});
	const data: unknown = await response.json();

	if (!response.ok) {
		const code =
			data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
				? data.error
				: undefined;

		throw new DonationAlertsError(response.status, code, 'token');
	}

	if (
		!data ||
		typeof data !== 'object' ||
		!('access_token' in data) ||
		typeof data.access_token !== 'string' ||
		!('expires_in' in data) ||
		typeof data.expires_in !== 'number' ||
		!Number.isFinite(data.expires_in) ||
		data.expires_in <= 0
	) {
		throw new Error('Некорректный ответ DonationAlerts');
	}

	const refreshToken =
		'refresh_token' in data && typeof data.refresh_token === 'string'
			? data.refresh_token
			: oldRefreshToken;

	if (!data.access_token || !refreshToken) throw new Error('Некорректный ответ DonationAlerts');

	return {
		accessToken: data.access_token,
		refreshToken,
		expiresAt: new Date(Date.now() + data.expires_in * 1000)
	};
}

export function exchangeDonationAlertsCode(code: string) {
	return requestTokens({
		grant_type: 'authorization_code',
		redirect_uri: getOAuthConfig().redirectUri,
		code
	});
}

export function refreshDonationAlertsTokens(refreshToken: string) {
	return requestTokens(
		{ grant_type: 'refresh_token', refresh_token: refreshToken, scope: SCOPES },
		refreshToken
	);
}

export async function getDonationAlertsProfile(accessToken: string) {
	const response = await fetch(new URL('/api/v1/user/oauth', BASE_URL), {
		headers: { Authorization: `Bearer ${accessToken}` },
		signal: AbortSignal.timeout(10000),
		redirect: 'error'
	});

	if (!response.ok) throw new DonationAlertsError(response.status, undefined, 'profile');

	const result: unknown = await response.json();

	if (
		!result ||
		typeof result !== 'object' ||
		!('data' in result) ||
		!result.data ||
		typeof result.data !== 'object' ||
		!('id' in result.data) ||
		typeof result.data.id !== 'number' ||
		!('name' in result.data) ||
		typeof result.data.name !== 'string'
	) {
		throw new Error('Некорректный ответ DonationAlerts');
	}

	return { id: String(result.data.id), name: result.data.name };
}
