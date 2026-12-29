import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getTwitchAccount, updateTwitchAccount } from '@db/actions/twitch';
import type { TTwitchAccount } from '@db/types';
import { createOAuth2Client } from '@server/services/oauth2';
import { sendTwitchMessage } from '@server/services/twitch';
import { decryptTwitchToken, encryptTwitchToken } from '@server/services/twitch/crypto';

vi.mock('$app/env/private', () => ({
	TWITCH_CLIENT_ID: 'client-id',
	TWITCH_CLIENT_SECRET: 'client-secret',
	TWITCH_REDIRECT_URI: 'https://example.com/callback',
	TWITCH_ENCRYPTION_KEY: 'a'.repeat(64)
}));
vi.mock('@db', () => ({ db: {} }));
vi.mock('@db/actions/user', () => ({ getUserByID: vi.fn() }));
vi.mock('@db/actions/twitch', () => ({
	getTwitchAccount: vi.fn(),
	updateTwitchAccount: vi.fn(),
	saveTwitchAccount: vi.fn(),
	deleteTwitchAccount: vi.fn()
}));
vi.mock('@server/services/oauth2', async (importOriginal) => ({
	...(await importOriginal<typeof import('@server/services/oauth2')>()),
	createOAuth2Client: vi.fn()
}));

function validationResponse(accountId: string) {
	return Response.json({
		client_id: 'client-id',
		user_id: accountId,
		login: `streamer-${accountId}`,
		scopes: ['user:write:chat', 'channel:read:redemptions'],
		expires_in: 3600
	});
}

function sentResponse() {
	return Response.json({ data: [{ message_id: 'message-id', is_sent: true, drop_reason: null }] });
}

describe('отправка сообщений в Twitch', () => {
	const accounts = new Map<number, TTwitchAccount>();
	const fetchMock = vi.fn<typeof fetch>();
	const refreshToken = vi.fn();

	beforeEach(() => {
		vi.resetAllMocks();
		vi.stubGlobal('fetch', fetchMock);
		vi.mocked(createOAuth2Client).mockReturnValue({
			getAuthorizationUrl: vi.fn(),
			exchangeCode: vi.fn(),
			refreshToken
		});
		accounts.clear();
		for (const [userId, accountId] of [
			[1, '42'],
			[2, '84']
		] as const) {
			accounts.set(userId, {
				id: userId,
				userId,
				accountId,
				accountName: `streamer-${accountId}`,
				accessToken: encryptTwitchToken(`access-${accountId}`),
				refreshToken: encryptTwitchToken(`refresh-${accountId}`),
				expiresAt: new Date('2030-01-01'),
				accessRevoked: false,
				trackedRewardIds: []
			});
		}
		vi.mocked(getTwitchAccount).mockImplementation(async (userId) => accounts.get(userId) ?? null);
		vi.mocked(updateTwitchAccount).mockImplementation(async (userId, fields) => {
			const account = accounts.get(userId);
			if (account) accounts.set(userId, { ...account, ...fields });
		});
	});

	afterEach(() => vi.unstubAllGlobals());

	it('отправляет сообщения через подключение пользователя в его канал и не использует чужое подключение', async () => {
		fetchMock
			.mockResolvedValueOnce(validationResponse('42'))
			.mockResolvedValueOnce(sentResponse())
			.mockResolvedValueOnce(validationResponse('84'))
			.mockResolvedValueOnce(sentResponse());

		expect(await sendTwitchMessage(1, 'Первый заказ')).toEqual({
			status: 'sent',
			messageId: 'message-id'
		});
		expect(await sendTwitchMessage(2, 'Второй заказ')).toEqual({
			status: 'sent',
			messageId: 'message-id'
		});
		expect(await sendTwitchMessage(3, 'Чужой заказ')).toEqual({ status: 'disconnected' });

		for (const [index, accountId, message] of [
			[1, '42', 'Первый заказ'],
			[3, '84', 'Второй заказ']
		] as const) {
			const [url, options] = fetchMock.mock.calls[index];
			expect(url).toBe('https://api.twitch.tv/helix/chat/messages');
			expect(options?.method).toBe('POST');
			const headers = new Headers(options?.headers);
			expect(headers.get('Authorization')).toBe(`Bearer access-${accountId}`);
			expect(headers.get('Client-Id')).toBe('client-id');
			expect(JSON.parse(String(options?.body))).toEqual({
				broadcaster_id: accountId,
				sender_id: accountId,
				message
			});
		}
		expect(fetchMock).toHaveBeenCalledTimes(4);
	});

	it('сохраняет обновлённые токены и использует новый access token для отправки', async () => {
		refreshToken.mockResolvedValue({
			accessToken: 'new-access',
			refreshToken: 'new-refresh',
			expiresAt: new Date('2030-01-01')
		});
		fetchMock
			.mockResolvedValueOnce(new Response(null, { status: 401 }))
			.mockResolvedValueOnce(validationResponse('42'))
			.mockImplementationOnce(async () => {
				const account = accounts.get(1)!;
				expect(decryptTwitchToken(account.accessToken)).toBe('new-access');
				expect(decryptTwitchToken(account.refreshToken)).toBe('new-refresh');
				return sentResponse();
			});

		expect(await sendTwitchMessage(1, 'Текущий заказ')).toEqual({
			status: 'sent',
			messageId: 'message-id'
		});
		expect(refreshToken).toHaveBeenCalledExactlyOnceWith('refresh-42');
		const [, options] = fetchMock.mock.calls[2];
		expect(new Headers(options?.headers).get('Authorization')).toBe('Bearer new-access');
		expect(fetchMock).toHaveBeenCalledTimes(3);
	});

	it.each([
		{
			scenario: 'отказ при HTTP 200',
			reply: async () =>
				Response.json({
					data: [
						{
							message_id: '',
							is_sent: false,
							drop_reason: { code: 'channel_suspended', message: 'Channel is suspended' }
						}
					]
				}),
			expected: { status: 'rejected', reason: 'Channel is suspended', code: 'channel_suspended' }
		},
		{
			scenario: 'отсутствие разрешения',
			reply: async () => Response.json({ message: 'Forbidden' }, { status: 403 }),
			expected: { status: 'rejected', reason: 'Forbidden' }
		},
		{
			scenario: 'ограничение частоты отправки',
			reply: async () => Response.json({ message: 'Too many requests' }, { status: 429 }),
			expected: { status: 'rate-limited' }
		},
		{
			scenario: 'сетевая ошибка после отправки запроса',
			reply: async () => {
				throw new TypeError('fetch failed');
			},
			expected: { status: 'unknown' }
		}
	])('не возвращает успех и не повторяет отправку: $scenario', async ({ reply, expected }) => {
		fetchMock.mockResolvedValueOnce(validationResponse('42')).mockImplementationOnce(reply);

		expect(await sendTwitchMessage(1, 'Текущий заказ')).toEqual(expected);
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});
});
