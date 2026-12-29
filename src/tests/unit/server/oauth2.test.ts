import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createOAuth2Client, OAuth2Error } from '@server/services/oauth2';

type TOAuth2Request = {
	url: string | undefined;
	method: string | undefined;
	headers: IncomingHttpHeaders;
	params: URLSearchParams;
};

type TOAuth2Reply = { status: number; body: unknown };

describe('серверный сервис OAuth2', () => {
	let server: Server;
	let origin: string;
	const requests: TOAuth2Request[] = [];
	const replies: (TOAuth2Reply | null)[] = [];
	const clientId = 'client-id';
	const clientSecret = 'client+secret/&=';
	const redirectUri = 'https://example.com/callback';

	function createClient() {
		return createOAuth2Client({
			clientId,
			clientSecret,
			redirectUri,
			authorizationUrl: `${origin}/authorize`,
			tokenUrl: `${origin}/token`,
			authorizationMethod: 'body'
		});
	}

	beforeEach(async () => {
		requests.length = 0;
		replies.length = 0;
		server = createServer(async (request, response) => {
			let body = '';
			for await (const chunk of request) body += chunk;
			requests.push({
				url: request.url,
				method: request.method,
				headers: request.headers,
				params: new URLSearchParams(body)
			});

			const reply = replies.shift();
			if (!reply) {
				request.socket.destroy();
				return;
			}

			response.writeHead(reply.status, { 'Content-Type': 'application/json' });
			response.end(JSON.stringify(reply.body));
		});
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
		const address = server.address();
		if (!address || typeof address === 'string')
			throw new Error('Не удалось запустить OAuth-сервер');
		origin = `http://127.0.0.1:${address.port}`;
	});

	afterEach(async () => {
		server.closeAllConnections();
		await new Promise<void>((resolve, reject) => {
			server.close((error) => (error ? reject(error) : resolve()));
		});
	});

	it('обменивает код и обновляет токены, сохраняя прежний refresh token, если новый не возвращён', async () => {
		const client = createClient();
		const state = 'state+/&=';
		const url = new URL(
			client.getAuthorizationUrl({ state, scopes: ['scope:first', 'scope:second'] })
		);
		expect(`${url.origin}${url.pathname}`).toBe(`${origin}/authorize`);
		expect(Object.fromEntries(url.searchParams)).toEqual({
			client_id: clientId,
			response_type: 'code',
			redirect_uri: redirectUri,
			scope: 'scope:first scope:second',
			state
		});
		expect(url.searchParams.has('client_secret')).toBe(false);

		replies.push(
			{
				status: 200,
				body: { access_token: 'access', refresh_token: 'refresh+/&=', expires_in: 3600 }
			},
			{
				status: 200,
				body: { access_token: 'new-access', refresh_token: 'new-refresh', expires_in: 3600 }
			},
			{ status: 200, body: { access_token: 'last-access', expires_in: 3600 } }
		);
		const startedAt = Date.now();
		const tokens = await client.exchangeCode('code+/&=');
		expect(tokens).toMatchObject({ accessToken: 'access', refreshToken: 'refresh+/&=' });
		expect(tokens.expiresAt.getTime()).toBeGreaterThanOrEqual(startedAt + 3600000);
		expect(tokens.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 3600000);

		const refreshed = await client.refreshToken(tokens.refreshToken);
		expect(refreshed).toMatchObject({ accessToken: 'new-access', refreshToken: 'new-refresh' });
		expect(await client.refreshToken(refreshed.refreshToken)).toMatchObject({
			accessToken: 'last-access',
			refreshToken: 'new-refresh'
		});

		expect(requests).toHaveLength(3);
		for (const request of requests) {
			expect(request.url).toBe('/token');
			expect(request.method).toBe('POST');
			expect(request.headers.authorization).toBeUndefined();
			expect(request.headers['content-type']).toContain('application/x-www-form-urlencoded');
			expect(request.params.get('client_id')).toBe(clientId);
			expect(request.params.get('client_secret')).toBe(clientSecret);
		}
		expect(Object.fromEntries(requests[0].params)).toEqual({
			grant_type: 'authorization_code',
			code: 'code+/&=',
			redirect_uri: redirectUri,
			client_id: clientId,
			client_secret: clientSecret
		});
		expect(requests[1].params.get('grant_type')).toBe('refresh_token');
		expect(requests[1].params.get('refresh_token')).toBe('refresh+/&=');
		expect(requests[2].params.get('refresh_token')).toBe('new-refresh');
	});

	it('сохраняет HTTP-отказ провайдера отдельно от сетевого сбоя и не повторяет запросы токенов', async () => {
		const client = createClient();
		const body = { error: 'Bad Request', status: 400, message: 'Invalid authorization code' };
		replies.push({ status: 400, body }, null);

		const httpError = await client.exchangeCode('invalid-code').catch((error: unknown) => error);
		expect(httpError).toBeInstanceOf(OAuth2Error);
		expect(httpError).toMatchObject({ status: 400, data: body });
		expect(requests).toHaveLength(1);

		const networkError = await client.refreshToken('refresh').catch((error: unknown) => error);
		expect(networkError).toBeInstanceOf(Error);
		expect(networkError).not.toBeInstanceOf(OAuth2Error);
		expect(requests).toHaveLength(2);
	});
});
