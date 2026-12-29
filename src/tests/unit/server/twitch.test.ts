import { beforeEach, describe, expect, it, vi } from 'vitest';

import { deleteTwitchAccount, getTwitchAccount, updateTwitchAccount } from '@db/actions/twitch';
import { getUserByID } from '@db/actions/user';
import type { TTwitchAccount } from '@db/types';
import { OAuth2Error } from '@server/services/oauth2';
import { disconnectTwitch, getTwitchConnection } from '@server/services/twitch';
import {
	refreshTwitchTokens,
	TwitchApiError,
	validateTwitchToken
} from '@server/services/twitch/api';
import { decryptTwitchToken, encryptTwitchToken } from '@server/services/twitch/crypto';

vi.mock('$app/env/private', () => ({ TWITCH_ENCRYPTION_KEY: 'a'.repeat(64) }));
vi.mock('@db', () => ({
	db: { transaction: (callback: (tx: object) => unknown) => callback({}) }
}));
vi.mock('@db/actions/user', () => ({ getUserByID: vi.fn() }));
vi.mock('@db/actions/twitch', () => ({
	getTwitchAccount: vi.fn(),
	updateTwitchAccount: vi.fn(),
	saveTwitchAccount: vi.fn(),
	deleteTwitchAccount: vi.fn()
}));
vi.mock('@server/services/twitch/api', async (importOriginal) => ({
	...(await importOriginal<typeof import('@server/services/twitch/api')>()),
	exchangeTwitchCode: vi.fn(),
	refreshTwitchTokens: vi.fn(),
	validateTwitchToken: vi.fn()
}));

describe('состояние подключения Twitch', () => {
	const expiresAt = new Date('2030-01-01');
	let account: TTwitchAccount | null;

	beforeEach(() => {
		vi.resetAllMocks();
		vi.mocked(getUserByID).mockResolvedValue({ id: 1 } as Awaited<ReturnType<typeof getUserByID>>);
		account = {
			id: 1,
			userId: 1,
			accountId: '42',
			accountName: 'streamer',
			accessRevoked: false,
			trackedRewardIds: [],
			accessToken: encryptTwitchToken('old-access'),
			refreshToken: encryptTwitchToken('old-refresh'),
			expiresAt: new Date('2020-01-01')
		};
		vi.mocked(getTwitchAccount).mockImplementation(async () => (account ? { ...account } : null));
		vi.mocked(updateTwitchAccount).mockImplementation(async (_userId, fields) => {
			if (account) account = { ...account, ...fields };
		});
		vi.mocked(deleteTwitchAccount).mockImplementation(async () => {
			account = null;
		});
	});

	it('обновляет и сохраняет оба токена после отказа в проверке старого', async () => {
		vi.mocked(validateTwitchToken)
			.mockRejectedValueOnce(new TwitchApiError(401, 'validate'))
			.mockResolvedValueOnce({ id: '42', name: 'streamer', expiresAt });
		vi.mocked(refreshTwitchTokens).mockResolvedValue({
			accessToken: 'new-access',
			refreshToken: 'new-refresh',
			expiresAt
		});
		expect(await getTwitchConnection(1)).toEqual({ status: 'connected', name: 'streamer' });
		const fields = vi.mocked(updateTwitchAccount).mock.calls[0][1];
		expect(decryptTwitchToken(fields.accessToken!)).toBe('new-access');
		expect(decryptTwitchToken(fields.refreshToken!)).toBe('new-refresh');
	});

	it('помечает доступ отозванным, если refresh-токен недействителен', async () => {
		vi.mocked(validateTwitchToken).mockRejectedValue(new TwitchApiError(401, 'validate'));
		vi.mocked(refreshTwitchTokens).mockRejectedValue(
			new OAuth2Error(400, { message: 'Invalid refresh token' })
		);
		expect(await getTwitchConnection(1)).toEqual({ status: 'revoked', name: 'streamer' });
		expect(updateTwitchAccount).toHaveBeenCalledWith(1, { accessRevoked: true });
	});

	it('сохраняет новые токены и не помечает доступ отозванным при ошибке сети', async () => {
		vi.mocked(validateTwitchToken)
			.mockRejectedValueOnce(new TwitchApiError(401, 'validate'))
			.mockRejectedValueOnce(new Error('network error'));
		vi.mocked(refreshTwitchTokens).mockResolvedValue({
			accessToken: 'new-access',
			refreshToken: 'new-refresh',
			expiresAt
		});
		expect(await getTwitchConnection(1)).toEqual({ status: 'unavailable' });
		const fields = vi.mocked(updateTwitchAccount).mock.calls[0][1];
		expect(decryptTwitchToken(fields.accessToken!)).toBe('new-access');
		expect(decryptTwitchToken(fields.refreshToken!)).toBe('new-refresh');
		expect(fields.accessRevoked).toBeUndefined();
	});

	it('обновляет токены один раз при одновременных проверках одного пользователя', async () => {
		const refresh = Promise.withResolvers<Awaited<ReturnType<typeof refreshTwitchTokens>>>();
		vi.mocked(validateTwitchToken).mockImplementation(async (accessToken) => {
			if (accessToken === 'old-access') throw new TwitchApiError(401, 'validate');
			return { id: '42', name: 'streamer', expiresAt };
		});
		vi.mocked(refreshTwitchTokens).mockReturnValue(refresh.promise);
		const checks = Promise.allSettled([getTwitchConnection(1), getTwitchConnection(1)]);

		try {
			await vi.waitFor(() => expect(refreshTwitchTokens).toHaveBeenCalledTimes(1));
		} finally {
			refresh.resolve({ accessToken: 'new-access', refreshToken: 'new-refresh', expiresAt });
			await checks;
		}

		expect(await checks).toEqual([
			{ status: 'fulfilled', value: { status: 'connected', name: 'streamer' } },
			{ status: 'fulfilled', value: { status: 'connected', name: 'streamer' } }
		]);
		expect(refreshTwitchTokens).toHaveBeenCalledTimes(1);
		expect(refreshTwitchTokens).toHaveBeenCalledWith('old-refresh');
		expect(vi.mocked(validateTwitchToken).mock.calls.map(([token]) => token)).toEqual([
			'old-access',
			'new-access',
			'new-access'
		]);
	});

	it('отключает аккаунт после незавершённой проверки, даже если проверка завершается ошибкой', async () => {
		const validation = Promise.withResolvers<Awaited<ReturnType<typeof validateTwitchToken>>>();
		vi.mocked(validateTwitchToken).mockReturnValue(validation.promise);
		const check = getTwitchConnection(1);
		let disconnect: Promise<void> | undefined;

		try {
			await vi.waitFor(() => expect(validateTwitchToken).toHaveBeenCalledTimes(1));
			disconnect = disconnectTwitch(1);
			await new Promise<void>((resolve) => setTimeout(resolve, 0));
			expect(deleteTwitchAccount).not.toHaveBeenCalled();
		} finally {
			validation.reject(new Error('network error'));
			await Promise.allSettled([check, disconnect]);
		}

		expect(await check).toEqual({ status: 'unavailable' });
		await disconnect;
		expect(deleteTwitchAccount).toHaveBeenCalledTimes(1);
		expect(await getTwitchConnection(1)).toEqual({ status: 'disconnected' });
	});
});
