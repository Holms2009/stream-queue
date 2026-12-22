import { TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET, TWITCH_REDIRECT_URI } from '$app/env/private';

import { twitchTokensSchema, twitchTokenValidationSchema } from './validation';

const AUTH_URL = 'https://id.twitch.tv/oauth2';
const SCOPE = 'user:write:chat';

type TwitchTokens = { accessToken: string; refreshToken: string; expiresAt: Date };

export class TwitchApiError extends Error {
	constructor(
		public status: number,
		public operation: 'token' | 'validate',
		public detail?: string
	) {
		super('Ошибка запроса к Twitch');
	}
}

function getConfig() {
	if (!TWITCH_CLIENT_ID || !TWITCH_CLIENT_SECRET || !TWITCH_REDIRECT_URI) {
		throw new Error('Не настроено подключение Twitch');
	}

	return {
		clientId: TWITCH_CLIENT_ID,
		clientSecret: TWITCH_CLIENT_SECRET,
		redirectUri: TWITCH_REDIRECT_URI
	};
}

export function getTwitchAuthorizationUrl(state: string) {
	const { clientId, redirectUri } = getConfig();
	const url = new URL(`${AUTH_URL}/authorize`);

	url.search = new URLSearchParams({
		client_id: clientId,
		redirect_uri: redirectUri,
		response_type: 'code',
		scope: SCOPE,
		state
	}).toString();

	return url.href;
}

async function getTokens(params: Record<string, string>): Promise<TwitchTokens> {
	const { clientId, clientSecret } = getConfig();

	const response = await fetch(`${AUTH_URL}/token`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({ ...params, client_id: clientId, client_secret: clientSecret }),
		redirect: 'error',
		signal: AbortSignal.timeout(10000)
	});

	const data: unknown = await response.json();

	if (!response.ok) {
		const detail =
			data && typeof data === 'object' && 'message' in data && typeof data.message === 'string'
				? data.message
				: undefined;
		throw new TwitchApiError(response.status, 'token', detail);
	}

	const tokens = twitchTokensSchema.parse(data);

	return {
		accessToken: tokens.access_token,
		refreshToken: tokens.refresh_token,
		expiresAt: new Date(Date.now() + tokens.expires_in * 1000)
	};
}

export function exchangeTwitchCode(code: string) {
	return getTokens({
		grant_type: 'authorization_code',
		redirect_uri: getConfig().redirectUri,
		code
	});
}

export function refreshTwitchTokens(refreshToken: string) {
	return getTokens({ grant_type: 'refresh_token', refresh_token: refreshToken });
}

export async function validateTwitchToken(accessToken: string) {
	const response = await fetch(`${AUTH_URL}/validate`, {
		headers: { Authorization: `Bearer ${accessToken}` },
		redirect: 'error',
		signal: AbortSignal.timeout(10000)
	});

	if (!response.ok) throw new TwitchApiError(response.status, 'validate');

	const data = twitchTokenValidationSchema.parse(await response.json());

	if (data.client_id !== getConfig().clientId || !data.scopes.includes(SCOPE)) {
		throw new TwitchApiError(401, 'validate', 'Неверное приложение или разрешение');
	}

	return {
		id: data.user_id,
		name: data.login,
		expiresAt: new Date(Date.now() + data.expires_in * 1000)
	};
}
