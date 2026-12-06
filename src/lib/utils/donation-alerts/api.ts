export type DonationAlertsConnection =
	{ status: 'disconnected' } | { status: 'connected' | 'revoked'; name: string };

export async function getDonationAlertsConnection(): Promise<DonationAlertsConnection> {
	const response = await fetch('/api/donation-alerts');

	if (!response.ok || response.redirected) {
		throw new Error('Не удалось получить состояние подключения');
	}

	return await response.json();
}

export async function disconnectDonationAlerts(): Promise<void> {
	const response = await fetch('/api/donation-alerts', { method: 'DELETE' });

	if (!response.ok || response.redirected) throw new Error('Не удалось отключить DonationAlerts');
}
