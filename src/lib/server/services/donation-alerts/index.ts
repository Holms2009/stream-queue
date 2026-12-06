import { db } from '@db';
import {
	deleteDonationAlertsAccount,
	getDonationAlertsAccount,
	insertDonationAlertsAccount,
	updateDonationAlertsAccount
} from '@db/actions/donation-alerts';
import { getUserByID } from '@db/actions/user';

import {
	DonationAlertsError,
	exchangeDonationAlertsCode,
	getDonationAlertsProfile,
	refreshDonationAlertsTokens
} from './api';
import { decryptDonationAlertsToken, encryptDonationAlertsToken } from './crypto';

export async function connectDonationAlerts(userId: number, code: string) {
	const tokens = await exchangeDonationAlertsCode(code);
	const profile = await getDonationAlertsProfile(tokens.accessToken);
	const fields = {
		accountId: profile.id,
		accountName: profile.name,
		accessToken: encryptDonationAlertsToken(tokens.accessToken),
		refreshToken: encryptDonationAlertsToken(tokens.refreshToken),
		expiresAt: tokens.expiresAt,
		accessRevoked: false
	};

	await db.transaction(async (transaction) => {
		await getUserByID(userId, transaction, true);

		const existing = await getDonationAlertsAccount(userId, transaction);

		if (existing) {
			await updateDonationAlertsAccount(userId, fields, transaction);
		} else {
			await insertDonationAlertsAccount({ userId, ...fields }, transaction);
		}
	});
}

export async function disconnectDonationAlerts(userId: number) {
	await db.transaction(async (transaction) => {
		await getUserByID(userId, transaction, true);
		await deleteDonationAlertsAccount(userId, transaction);
	});
}

export async function getDonationAlertsConnection(userId: number) {
	return await db.transaction(async (transaction) => {
		await getUserByID(userId, transaction, true);

		const account = await getDonationAlertsAccount(userId, transaction);

		if (!account) return { status: 'disconnected' as const };
		if (account.accessRevoked) return { status: 'revoked' as const, name: account.accountName };

		let accessToken = decryptDonationAlertsToken(account.accessToken);
		let refreshToken = decryptDonationAlertsToken(account.refreshToken);

		async function refreshTokens() {
			const tokens = await refreshDonationAlertsTokens(refreshToken);
			accessToken = tokens.accessToken;
			refreshToken = tokens.refreshToken;
			await updateDonationAlertsAccount(
				userId,
				{
					accessToken: encryptDonationAlertsToken(tokens.accessToken),
					refreshToken: encryptDonationAlertsToken(tokens.refreshToken),
					expiresAt: tokens.expiresAt
				},
				transaction
			);
		}

		try {
			if (account.expiresAt.getTime() <= Date.now()) await refreshTokens();

			let profile;

			try {
				profile = await getDonationAlertsProfile(accessToken);
			} catch (error) {
				if (!(error instanceof DonationAlertsError) || error.status !== 401) throw error;
				await refreshTokens();
				profile = await getDonationAlertsProfile(accessToken);
			}

			if (profile.name !== account.accountName) {
				await updateDonationAlertsAccount(userId, { accountName: profile.name }, transaction);
			}

			return { status: 'connected' as const, name: profile.name };
		} catch (error) {
			if (
				error instanceof DonationAlertsError &&
				((error.operation === 'profile' && error.status === 401) ||
					(error.operation === 'token' && error.code === 'invalid_grant'))
			) {
				await updateDonationAlertsAccount(userId, { accessRevoked: true }, transaction);

				return { status: 'revoked' as const, name: account.accountName };
			}

			return { status: 'unavailable' as const };
		}
	});
}
