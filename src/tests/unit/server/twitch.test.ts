import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getTwitchAccount, updateTwitchAccount } from '@db/actions/twitch';
import { getUserByID } from '@db/actions/user';
import type { TTwitchAccount } from '@db/types';
import { getTwitchConnection } from '@server/services/twitch';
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
	beforeEach(() => {
		vi.resetAllMocks();
		vi.mocked(getUserByID).mockResolvedValue({ id: 1 } as Awaited<ReturnType<typeof getUserByID>>);
		vi.mocked(getTwitchAccount).mockResolvedValue({
			id: 1,
			userId: 1,
			accountId: '42',
			accountName: 'streamer',
			accessRevoked: false,
			accessToken: encryptTwitchToken('old-access'),
			refreshToken: encryptTwitchToken('old-refresh'),
			expiresAt: new Date('2020-01-01')
		} satisfies TTwitchAccount);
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
			new TwitchApiError(400, 'token', 'Invalid refresh token')
		);
		expect(await getTwitchConnection(1)).toEqual({ status: 'revoked', name: 'streamer' });
		expect(updateTwitchAccount).toHaveBeenCalledWith(1, { accessRevoked: true }, expect.anything());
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
});
