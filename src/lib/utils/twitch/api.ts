import type { TwitchConnection, TwitchRewardsData, TwitchRewardsState } from './types';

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

export async function saveTwitchRewards(trackedRewardIds: string[]): Promise<TwitchRewardsData> {
	const response = await fetch('/api/twitch/rewards', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ trackedRewardIds })
	});
	if (response.redirected) throw new Error('Не удалось сохранить выбор наград');
	if (!response.ok) {
		const data = await response.json().catch(() => null);
		throw new Error(data?.error ?? 'Не удалось сохранить выбор наград');
	}

	const result: TwitchRewardsState = await response.json();
	if (result.status !== 'ready') throw new Error('Не удалось сохранить выбор наград');

	return result;
}
