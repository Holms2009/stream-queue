import { getDonationAlertsAccount } from '@db/actions/donation-alerts';

import { publishEvent } from '../events';
import { startDonationAlertsDonations } from './donations';

type Connection = {
	present: boolean;
	timer?: ReturnType<typeof setTimeout>;
	retry?: ReturnType<typeof setTimeout>;
	stop?: () => Promise<void>;
	work: Promise<void>;
};

const users = new Map<number, Connection>();

function enqueue(connection: Connection, operation: () => Promise<void>) {
	connection.work = connection.work.then(operation).catch((error: unknown) => {
		console.error('Ошибка управления подключением DonationAlerts:', error);
	});
}

async function start(userId: number, connection: Connection) {
	if (connection.stop || users.get(userId) !== connection) return;

	try {
		const account = await getDonationAlertsAccount(userId);

		if (!account || account.accessRevoked || users.get(userId) !== connection) return;

		connection.stop = await startDonationAlertsDonations(userId, (donation) => {
			publishEvent(`user:${userId}`, 'donation-alerts:donation', donation);
		});
	} catch (error) {
		console.error('Не удалось подключиться к DonationAlerts:', error);

		if (users.get(userId) === connection && !connection.retry) {
			connection.retry = setTimeout(() => {
				connection.retry = undefined;
				enqueue(connection, () => start(userId, connection));
			}, 30000);
		}
	}
}

export function startDonationAlertsForUser(userId: number) {
	const connection = users.get(userId) ?? { present: true, work: Promise.resolve() };

	users.set(userId, connection);
	connection.present = true;

	if (connection.timer) clearTimeout(connection.timer);

	connection.timer = undefined;

	enqueue(connection, () => start(userId, connection));
}

export function stopDonationAlertsForUser(userId: number) {
	const connection = users.get(userId);

	if (!connection) return;

	connection.present = false;
	connection.timer = setTimeout(() => {
		connection.timer = undefined;

		enqueue(connection, async () => {
			if (connection.present) return;
			if (connection.retry) clearTimeout(connection.retry);

			connection.retry = undefined;
			await connection.stop?.();
			connection.stop = undefined;

			if (!connection.present) {
				users.delete(userId);
			} else {
				await start(userId, connection);
			}
		});
	}, 30000);
}

export function refreshDonationAlertsForUser(userId: number) {
	const connection = users.get(userId);

	if (!connection) return;

	enqueue(connection, async () => {
		await connection.stop?.();
		connection.stop = undefined;
		await start(userId, connection);
	});
}
