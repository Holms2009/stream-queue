export async function createQueue(): Promise<void> {
	const response = await fetch('/api/queues', { method: 'POST' });

	if (!response.ok) throw await response.json();
}
