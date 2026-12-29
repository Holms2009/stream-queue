import { startDonationAlertsSource } from '../donation-alerts/source';
import { startTwitchSource } from '../twitch/source';
import type { TSourceProvider, TSourceStart } from './types';

export const providers: Record<TSourceProvider, TSourceStart> = {
	'donation-alerts': startDonationAlertsSource,
	twitch: startTwitchSource
};
