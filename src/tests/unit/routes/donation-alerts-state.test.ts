import { describe, expect, it, vi } from 'vitest';

import { connectDonationAlerts } from '@server/services/donation-alerts';
import { getOAuthStateCookie } from '@server/services/donation-alerts/crypto';

import { GET } from '../../../routes/api/donation-alerts/callback/+server';

vi.mock('$app/env/private', () => ({ DONATION_ALERTS_ENCRYPTION_KEY: 'a'.repeat(64) }));
vi.mock('@server/services/donation-alerts', () => ({ connectDonationAlerts: vi.fn() }));
vi.mock('@server/services/donation-alerts/presence', () => ({
	refreshDonationAlertsForUser: vi.fn()
}));

describe('защита подключения DonationAlerts', () => {
	it('отклоняет state, подписанный для другой сессии', async () => {
		const cookie = getOAuthStateCookie('state', 'other-session');
		const request = {
			locals: { session: { id: 'current-session', userId: 1 } },
			cookies: { get: () => cookie, delete: vi.fn() },
			url: new URL('http://localhost/api/donation-alerts/callback?state=state&code=code')
		} as unknown as Parameters<typeof GET>[0];

		const response = await GET(request);

		expect(response.status).toBe(400);
		expect(connectDonationAlerts).not.toHaveBeenCalled();
	});
});
