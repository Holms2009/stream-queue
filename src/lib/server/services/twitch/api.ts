import { TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET, TWITCH_REDIRECT_URI } from '$app/env/private';

import { createOAuth2Client } from '@server/services/oauth2';

import {
	twitchChatMessageResponseSchema,
	twitchErrorResponseSchema,
	twitchRewardsResponseSchema,
	twitchTokenValidationSchema
} from './validation';

const AUTH_URL = 'https://id.twitch.tv/oauth2';
const API_URL = 'https://api.twitch.tv/helix';
const SCOPES = ['user:write:chat', 'channel:read:redemptions'];

export class TwitchApiError extends Error {
	constructor(
		public status: number,
		public operation: 'validate' | 'chat' | 'rewards' | 'subscription',
		public detail?: string
	) {
		super('Ошибка запроса к Twitch');
	}
}

function getErrorDetail(data: unknown) {
	return twitchErrorResponseSchema.safeParse(data).data?.message;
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

function getOAuth2Client() {
	return createOAuth2Client({
		...getConfig(),
		authorizationUrl: `${AUTH_URL}/authorize`,
		tokenUrl: `${AUTH_URL}/token`,
		authorizationMethod: 'body'
	});
}

export function getTwitchAuthorizationUrl(state: string) {
	return getOAuth2Client().getAuthorizationUrl({ state, scopes: SCOPES });
}

export function exchangeTwitchCode(code: string) {
	return getOAuth2Client().exchangeCode(code);
}

export function refreshTwitchTokens(refreshToken: string) {
	return getOAuth2Client().refreshToken(refreshToken);
}

export async function subscribeToTwitchRedemptions(
	accessToken: string,
	accountId: string,
	sessionId: string,
	signal: AbortSignal
) {
	const response = await fetch(`${API_URL}/eventsub/subscriptions`, {
		method: 'POST',
		headers: {
			Authorization: `Bearer ${accessToken}`,
			'Client-Id': getConfig().clientId,
			'Content-Type': 'application/json'
		},
		body: JSON.stringify({
			type: 'channel.channel_points_custom_reward_redemption.add',
			version: '1',
			condition: { broadcaster_user_id: accountId },
			transport: { method: 'websocket', session_id: sessionId }
		}),
		redirect: 'error',
		signal: AbortSignal.any([signal, AbortSignal.timeout(10000)])
	});

	if (!response.ok && response.status !== 409) {
		throw new TwitchApiError(
			response.status,
			'subscription',
			getErrorDetail(await response.json().catch(() => null))
		);
	}

	await response.body?.cancel();
}

export async function validateTwitchToken(accessToken: string) {
	const response = await fetch(`${AUTH_URL}/validate`, {
		headers: { Authorization: `Bearer ${accessToken}` },
		redirect: 'error',
		signal: AbortSignal.timeout(10000)
	});

	if (!response.ok) throw new TwitchApiError(response.status, 'validate');

	const data = twitchTokenValidationSchema.parse(await response.json());

	if (data.client_id !== getConfig().clientId) {
		throw new TwitchApiError(401, 'validate', 'Неверное приложение или разрешение');
	}

	if (SCOPES.some((scope) => !data.scopes.includes(scope))) {
		throw new TwitchApiError(403, 'validate', 'Не предоставлены необходимые разрешения');
	}

	return {
		id: data.user_id,
		name: data.login,
		expiresAt: new Date(Date.now() + data.expires_in * 1000)
	};
}

export async function getTwitchCustomRewards(accessToken: string, accountId: string) {
	const { clientId } = getConfig();
	const url = new URL(`${API_URL}/channel_points/custom_rewards`);

	url.searchParams.set('broadcaster_id', accountId);

	const response = await fetch(url, {
		headers: { Authorization: `Bearer ${accessToken}`, 'Client-Id': clientId },
		redirect: 'error',
		signal: AbortSignal.timeout(10000)
	});

	if (!response.ok) {
		const data: unknown = await response.json().catch(() => null);
		throw new TwitchApiError(response.status, 'rewards', getErrorDetail(data));
	}

	const { data } = twitchRewardsResponseSchema.parse(await response.json());
	return data;
}

export async function sendTwitchChatMessage(
	accessToken: string,
	accountId: string,
	message: string
) {
	const { clientId } = getConfig();
	const response = await fetch(`${API_URL}/chat/messages`, {
		method: 'POST',
		headers: {
			Authorization: `Bearer ${accessToken}`,
			'Client-Id': clientId,
			'Content-Type': 'application/json'
		},
		body: JSON.stringify({ broadcaster_id: accountId, sender_id: accountId, message }),
		redirect: 'error',
		signal: AbortSignal.timeout(10000)
	});

	if (!response.ok) {
		const data: unknown = await response.json().catch(() => null);

		throw new TwitchApiError(response.status, 'chat', getErrorDetail(data));
	}

	const { data } = twitchChatMessageResponseSchema.parse(await response.json());

	return data[0];
}
