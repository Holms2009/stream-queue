import { getDonationAlertsAccount } from '@db/actions/donation-alerts';

import type { TSourceContext } from '../sources/types';
import { startDonationAlertsDonations } from './donations';

export async function startDonationAlertsSource(userId: number, { signal, emit }: TSourceContext) {
	const account = await getDonationAlertsAccount(userId);

	if (!account || account.accessRevoked || signal.aborted) return null;

	const stop = await startDonationAlertsDonations(userId, (donation) => {
		if (!signal.aborted) emit('donation-alerts:donation', donation);
	});

	if (signal.aborted) {
		await stop();
		return null;
	}

	return { stop };
}
