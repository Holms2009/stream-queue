import postgres from 'postgres';

export async function getDiagnosticDonationAlertsAccount(userId) {
	if (!process.env.DATABASE_URL) throw new Error('Не задан DATABASE_URL');

	const client = postgres(process.env.DATABASE_URL, { max: 1, connect_timeout: 10 });

	try {
		const [account] = await client`
			SELECT "accountId", "accessToken", "expiresAt", "accessRevoked"
			FROM donation_alerts_accounts
			WHERE "userId" = ${userId}
			LIMIT 1
		`;

		return account ?? null;
	} catch {
		throw new Error('Не удалось прочитать подключение DonationAlerts из БД');
	} finally {
		await client.end({ timeout: 5 });
	}
}
