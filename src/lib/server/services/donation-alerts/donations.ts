import Centrifuge from 'centrifuge';

import { db } from '@db';
import {
	getDonationAlertsAccount,
	insertDonationAlertsDonation,
	updateDonationAlertsAccount
} from '@db/actions/donation-alerts';
import { getUserByID } from '@db/actions/user';
import type { TDonationAlertsDonation } from '@db/types';

import { DonationAlertsError, getDonationAlertsProfile, requestDonationAlertsApi } from './api';
import { getDonationAlertsAccessToken } from './index';
import {
	donationSchema,
	donationsPageSchema,
	subscriptionSchema,
	type Donation
} from './validation';

const WEBSOCKET_URL = 'wss://centrifugo.donationalerts.com/connection/websocket';

async function authorized<T>(userId: number, operation: (token: string) => Promise<T>): Promise<T> {
	let token = await getDonationAlertsAccessToken(userId);

	try {
		return await operation(token);
	} catch (error) {
		if (!(error instanceof DonationAlertsError) || error.status !== 401) throw error;

		token = await getDonationAlertsAccessToken(userId, token);

		return operation(token);
	}
}

async function saveDonation(userId: number, accountId: string, donation: Donation) {
	return db.transaction(async (transaction) => {
		await getUserByID(userId, transaction, true);

		const account = await getDonationAlertsAccount(userId, transaction);

		if (!account || account.accountId !== accountId) {
			throw new Error('Подключение DonationAlerts изменилось');
		}

		if (account.lastDonationId && BigInt(donation.id) <= BigInt(account.lastDonationId)) {
			return null;
		}

		return insertDonationAlertsDonation(
			{
				userId,
				donationId: String(donation.id),
				username: donation.username,
				message: donation.message ?? '',
				amount: String(donation.amount),
				currency: donation.currency,
				donationTime: donation.created_at
			},
			transaction
		);
	});
}

async function updateCheckpoint(userId: number, accountId: string, donationId: string) {
	await db.transaction(async (transaction) => {
		await getUserByID(userId, transaction, true);

		const account = await getDonationAlertsAccount(userId, transaction);

		if (!account || account.accountId !== accountId) {
			throw new Error('Подключение DonationAlerts изменилось');
		}

		if (
			account.lastDonationId &&
			(!donationId || BigInt(donationId) <= BigInt(account.lastDonationId))
		) {
			return;
		}

		await updateDonationAlertsAccount(userId, { lastDonationId: donationId }, transaction);
	});
}

export async function startDonationAlertsDonations(
	userId: number,
	onDonation: (donation: TDonationAlertsDonation) => void
) {
	const profile = await authorized(userId, getDonationAlertsProfile);

	if (!profile.socketConnectionToken) throw new Error('DonationAlerts не вернул токен соединения');

	const channel = `$alerts:donation_${profile.id}`;

	let stopped = false;
	let synced = false;
	let retry: ReturnType<typeof setTimeout> | undefined;
	let work: Promise<void> = Promise.resolve();

	async function save(donation: Donation) {
		if (!donation.message?.trim()) return null;

		const inserted = await saveDonation(userId, profile.id, donation);
		if (inserted) onDonation(inserted);
		return inserted;
	}

	async function recover() {
		if (stopped) return;

		synced = false;

		const account = await getDonationAlertsAccount(userId);

		if (!account || account.accountId !== profile.id) {
			throw new Error('Подключение DonationAlerts изменилось');
		}

		const checkpoint = account.lastDonationId;
		let newest: string | undefined;
		let found = checkpoint === '';
		let page = 1;

		while (!stopped) {
			const response = await authorized(userId, (token) =>
				requestDonationAlertsApi('alerts/donations', token, { page })
			);
			const result = donationsPageSchema.parse(response);

			for (const donation of result.data) {
				if (newest === undefined || BigInt(donation.id) > BigInt(newest)) {
					newest = String(donation.id);
				}
			}

			if (checkpoint === null) break;

			for (const donation of result.data) {
				if (String(donation.id) === checkpoint) found = true;
				else if (checkpoint === '' || BigInt(donation.id) > BigInt(checkpoint)) {
					await save(donation);
				}
			}

			if ((checkpoint && found) || result.meta.current_page >= result.meta.last_page) break;

			page++;
		}

		if (stopped) return;
		if (checkpoint && !found) {
			throw new Error('Контрольный донат не найден в истории DonationAlerts');
		}

		if (newest || checkpoint === null) await updateCheckpoint(userId, profile.id, newest ?? '');

		synced = true;
	}

	function enqueue(operation: () => Promise<void>) {
		work = work.then(operation).catch((error: unknown) => {
			console.error('Ошибка обработки донатов DonationAlerts:', error);
			synced = false;

			if (!stopped && !retry) {
				retry = setTimeout(() => {
					retry = undefined;
					enqueue(recover);
				}, 30000);
			}
		});
	}

	const client = new Centrifuge(WEBSOCKET_URL, {
		websocket: WebSocket,
		onPrivateSubscribe: (context, callback) => {
			void authorized(userId, (token) =>
				requestDonationAlertsApi('centrifuge/subscribe', token, { body: context.data })
			)
				.then((response) => callback({ status: 200, data: subscriptionSchema.parse(response) }))
				.catch((error: unknown) => {
					console.error('Ошибка подписки DonationAlerts:', error);
					callback({ status: 500, data: { channels: [] } });
				});
		}
	});

	client.setToken(profile.socketConnectionToken);
	client.on('disconnect', () =>
		enqueue(async () => {
			synced = false;
		})
	);
	client.subscribe(channel, {
		subscribe: () => enqueue(recover),
		publish: ({ data }: { data: unknown }) => {
			enqueue(async () => {
				const donation = donationSchema.parse(data);
				const inserted = await save(donation);
				if (synced && (inserted || !donation.message?.trim())) {
					await updateCheckpoint(userId, profile.id, String(donation.id));
				}
			});
		}
	});
	client.connect();

	return async () => {
		stopped = true;

		if (retry) clearTimeout(retry);

		client.disconnect();
		await work;
	};
}
