export type TwitchConnection =
	{ status: 'disconnected' } | { status: 'connected' | 'revoked'; name: string };

export async function getTwitchConnection(): Promise<TwitchConnection> {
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
