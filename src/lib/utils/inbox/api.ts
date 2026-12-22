import type { MessageRequestLink } from './index';

export async function deleteDonation(id: number): Promise<void> {
	const response = await fetch('/api/donation-alerts/donations/delete', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ id })
	});

	if (!response.ok) throw new Error('Не удалось удалить сообщение');
}

export async function markDonationRead(id: number): Promise<void> {
	const response = await fetch('/api/donation-alerts/donations/read', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ id })
	});

	if (!response.ok) throw new Error('Не удалось обновить сообщение');
}

export async function createDonationRequests(data: {
	id: number;
	queueId: number;
	useVideoTitles: boolean;
	links: MessageRequestLink[];
}): Promise<void> {
	const response = await fetch('/api/donation-alerts/donations/create-requests', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(data)
	});

	if (!response.ok) throw new Error('Не удалось создать заказы');
}
export async function getVideoTitle(videoId: string, signal: AbortSignal): Promise<string | null> {
	try {
		const response = await fetch('/api/youtube/title', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ videoId }),
			signal
		});
		if (!response.ok) return null;
		const data: unknown = await response.json();
		return data && typeof data === 'object' && 'title' in data && typeof data.title === 'string'
			? data.title
			: null;
	} catch {
		return null;
	}
}
