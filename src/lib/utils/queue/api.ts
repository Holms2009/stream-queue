export async function createQueue(): Promise<void> {
	const response = await fetch('/api/queues', { method: 'POST' });

	if (!response.ok) throw await response.json();
}

export async function saveQueuePublication(
	queueId: number,
	data: { title: string | null; description: string | null }
): Promise<{ publicId: string }> {
	const response = await fetch(`/api/queues/${queueId}/publication`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(data)
	});

	if (!response.ok) throw new Error('Не удалось сохранить настройки очереди');

	return response.json();
}
