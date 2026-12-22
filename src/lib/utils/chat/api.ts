import type { ChatMessageResult } from './types';

export async function sendChatMessage(text: string): Promise<ChatMessageResult[]> {
	const response = await fetch('/api/chat/messages', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ text })
	});

	if (!response.ok) throw new Error('Не удалось отправить сообщение в чаты');

	return response.json();
}
