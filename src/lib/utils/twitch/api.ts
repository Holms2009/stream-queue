import type { ServiceConnection } from '@utils/service-connection/types';

export async function getTwitchConnection(): Promise<ServiceConnection> {
	const response = await fetch('/api/twitch');

	if (!response.ok || response.redirected) {
		throw new Error('Не удалось получить состояние подключения');
	}

	return await response.json();
}

export async function disconnectTwitch(): Promise<void> {
	const response = await fetch('/api/twitch', { method: 'DELETE' });

	if (!response.ok || response.redirected) throw new Error('Не удалось отключить Twitch');
}
