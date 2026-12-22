import {
	TWITCH_CLIENT_ID,
	TWITCH_CLIENT_SECRET,
	TWITCH_ENCRYPTION_KEY,
	TWITCH_REDIRECT_URI
} from '$app/env/private';

import { getTwitchAccountUserIds } from '@db/actions/twitch';

import { getTwitchConnection } from './index';

const INTERVAL = 60 * 60 * 1000;
let timer: ReturnType<typeof setInterval> | undefined;
let running = false;

async function validateAccounts() {
	if (running) return;
	running = true;
	try {
		const accounts = await getTwitchAccountUserIds();

		for (let index = 0; index < accounts.length; index += 10) {
			const batch = accounts.slice(index, index + 10);
			const results = await Promise.allSettled(
				batch.map(({ userId }) => getTwitchConnection(userId))
			);

			if (
				results.some(
					(result) => result.status === 'rejected' || result.value.status === 'unavailable'
				)
			) {
				console.error('Не удалось проверить некоторые подключения Twitch');
			}
		}
	} catch {
		console.error('Не удалось проверить подключения Twitch');
	} finally {
		running = false;
	}
}

export function startTwitchValidation() {
	if (
		timer ||
		!TWITCH_CLIENT_ID ||
		!TWITCH_CLIENT_SECRET ||
		!TWITCH_ENCRYPTION_KEY ||
		!TWITCH_REDIRECT_URI
	)
		return;
	void validateAccounts();
	timer = setInterval(() => void validateAccounts(), INTERVAL);
	timer.unref();
}
