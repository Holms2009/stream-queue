import type { ChatDeliveryResult, ChatMessageResult } from '@utils/chat/types';

import { sendTwitchMessage } from './services/twitch';

type ChatService = {
	provider: string;
	name: string;
	sendMessage: (userId: number, text: string) => Promise<ChatDeliveryResult>;
};

const services: ChatService[] = [
	{ provider: 'twitch', name: 'Twitch', sendMessage: sendTwitchMessage }
];

export async function sendChatMessage(userId: number, text: string): Promise<ChatMessageResult[]> {
	const results = await Promise.all(
		services.map(async ({ provider, name, sendMessage }) => {
			try {
				const result = await sendMessage(userId, text);
				return { ...result, provider, name };
			} catch (error) {
				console.error('Не удалось получить результат отправки в чат:', provider, error);
				return { provider, name, status: 'unknown' as const };
			}
		})
	);

	return results.filter(({ status }) => status !== 'disconnected');
}
