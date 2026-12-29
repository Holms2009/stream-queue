import { AuthorizationCode } from 'simple-oauth2';

import type { TOAuth2AuthorizationParams, TOAuth2ClientConfig, TOAuth2Tokens } from './types';
import { oauth2HttpErrorSchema, oauth2TokensSchema } from './validation';

export class OAuth2Error extends Error {
	constructor(
		public status: number,
		public data: unknown,
		options?: ErrorOptions
	) {
		super('Ошибка запроса OAuth2', options);
	}
}

function parseTokens(data: unknown): TOAuth2Tokens {
	const tokens = oauth2TokensSchema.parse(data);

	return {
		accessToken: tokens.access_token,
		refreshToken: tokens.refresh_token,
		expiresAt: tokens.expires_at
	};
}

function rethrowOAuth2Error(error: unknown): never {
	const parsed = oauth2HttpErrorSchema.safeParse(error);

	if (parsed.success) {
		throw new OAuth2Error(parsed.data.output.statusCode, parsed.data.data.payload, {
			cause: error
		});
	}

	throw error;
}

export function createOAuth2Client({
	clientId,
	clientSecret,
	redirectUri,
	authorizationUrl,
	tokenUrl,
	authorizationMethod
}: TOAuth2ClientConfig) {
	const client = new AuthorizationCode({
		client: { id: clientId, secret: clientSecret },
		auth: {
			tokenHost: new URL(tokenUrl).origin,
			tokenPath: tokenUrl,
			authorizePath: authorizationUrl
		},
		options: { authorizationMethod, bodyFormat: 'form' },
		http: { timeout: 10000, redirects: 0 }
	});

	function getAuthorizationUrl({ state, scopes }: TOAuth2AuthorizationParams) {
		return client.authorizeURL({ redirect_uri: redirectUri, state, scope: scopes });
	}

	async function exchangeCode(code: string) {
		try {
			const { token } = await client.getToken({ code, redirect_uri: redirectUri });
			return parseTokens(token);
		} catch (error) {
			rethrowOAuth2Error(error);
		}
	}

	async function refreshToken(refreshToken: string) {
		try {
			const current = client.createToken({ refresh_token: refreshToken });
			const { token } = await current.refresh();
			return parseTokens({ ...token, refresh_token: token.refresh_token ?? refreshToken });
		} catch (error) {
			rethrowOAuth2Error(error);
		}
	}

	return { getAuthorizationUrl, exchangeCode, refreshToken };
}
