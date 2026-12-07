import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
	getDonationAlertsAccount,
	insertDonationAlertsAccount,
	updateDonationAlertsAccount
} from '@db/actions/donation-alerts';
import {
	connectDonationAlerts,
	getDonationAlertsConnection
} from '@server/services/donation-alerts';
import {
	exchangeDonationAlertsCode,
	getDonationAlertsProfile,
	refreshDonationAlertsTokens
} from '@server/services/donation-alerts/api';
import {
	decryptDonationAlertsToken,
	encryptDonationAlertsToken
} from '@server/services/donation-alerts/crypto';

vi.mock('$app/env/private', () => ({ DONATION_ALERTS_ENCRYPTION_KEY: 'a'.repeat(64) }));
vi.mock('@db', () => ({
	db: { transaction: (callback: (tx: object) => unknown) => callback({}) }
}));
vi.mock('@db/actions/user', () => ({ getUserByID: vi.fn() }));
vi.mock('@db/actions/donation-alerts', () => ({
	getDonationAlertsAccount: vi.fn(),
	insertDonationAlertsAccount: vi.fn(),
	updateDonationAlertsAccount: vi.fn(),
	deleteDonationAlertsAccount: vi.fn()
}));
vi.mock('@server/services/donation-alerts/api', () => ({
	DonationAlertsError: class extends Error {},
	exchangeDonationAlertsCode: vi.fn(),
	getDonationAlertsProfile: vi.fn(),
	refreshDonationAlertsTokens: vi.fn()
}));

describe('подключение DonationAlerts', () => {
	beforeEach(() => vi.resetAllMocks());

	it('шифрует оба токена перед сохранением', async () => {
		vi.mocked(exchangeDonationAlertsCode).mockResolvedValue({
			accessToken: 'access-secret',
			refreshToken: 'refresh-secret',
			expiresAt: new Date('2030-01-01')
		});
		vi.mocked(getDonationAlertsProfile).mockResolvedValue({ id: '42', name: 'streamer' });
		vi.mocked(getDonationAlertsAccount).mockResolvedValue(null);

		await connectDonationAlerts(1, 'code');

		const saved = vi.mocked(insertDonationAlertsAccount).mock.calls[0][0];
		expect(saved.accessToken).not.toContain('access-secret');
		expect(saved.refreshToken).not.toContain('refresh-secret');
		expect(decryptDonationAlertsToken(saved.accessToken)).toBe('access-secret');
		expect(decryptDonationAlertsToken(saved.refreshToken)).toBe('refresh-secret');
	});

	it('сбрасывает контрольную точку при подключении другого аккаунта', async () => {
		vi.mocked(exchangeDonationAlertsCode).mockResolvedValue({
			accessToken: 'access-secret',
			refreshToken: 'refresh-secret',
			expiresAt: new Date('2030-01-01')
		});
		vi.mocked(getDonationAlertsProfile).mockResolvedValue({ id: '43', name: 'streamer' });
		vi.mocked(getDonationAlertsAccount).mockResolvedValue({
			id: 1,
			userId: 1,
			accountId: '42',
			accountName: 'streamer',
			accessRevoked: false,
			lastDonationId: '10',
			accessToken: 'encrypted-access',
			refreshToken: 'encrypted-refresh',
			expiresAt: new Date('2030-01-01')
		});

		await connectDonationAlerts(1, 'code');

		expect(updateDonationAlertsAccount).toHaveBeenCalledWith(
			1,
			expect.objectContaining({ accountId: '43', lastDonationId: null }),
			expect.anything()
		);
	});

	it('сохраняет новые токены при временной ошибке получения профиля', async () => {
		vi.mocked(getDonationAlertsAccount).mockResolvedValue({
			id: 1,
			userId: 1,
			accountId: '42',
			accountName: 'streamer',
			accessRevoked: false,
			lastDonationId: null,
			accessToken: encryptDonationAlertsToken('old-access'),
			refreshToken: encryptDonationAlertsToken('old-refresh'),
			expiresAt: new Date('2020-01-01')
		});
		vi.mocked(refreshDonationAlertsTokens).mockResolvedValue({
			accessToken: 'new-access',
			refreshToken: 'new-refresh',
			expiresAt: new Date('2030-01-01')
		});
		vi.mocked(getDonationAlertsProfile).mockRejectedValue(new Error('network error'));

		expect(await getDonationAlertsConnection(1)).toEqual({ status: 'unavailable' });
		const fields = vi.mocked(updateDonationAlertsAccount).mock.calls[0][1];
		expect(decryptDonationAlertsToken(fields.accessToken!)).toBe('new-access');
		expect(decryptDonationAlertsToken(fields.refreshToken!)).toBe('new-refresh');
		expect(fields.accessRevoked).toBeUndefined();
	});
});
