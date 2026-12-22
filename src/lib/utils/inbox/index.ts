export type TInboxMessage = {
	id: number;
	provider: 'donation-alerts';
	username: string;
	message: string;
	time: string;
	isNew: boolean;
	donation?: { amount: string; currency: string };
};
export type MessageLink = { url: string; title: string | null };
export type MessageRequestLink = MessageLink & { isUrgent: boolean };
export type MessagePart = { type: 'text'; value: string } | { type: 'link'; value: string };

export function getMessageParts(message: string): MessagePart[] {
	const parts: MessagePart[] = [];
	let position = 0;

	for (const match of message.matchAll(/https?:\/\/[^\s<>"']+/gi)) {
		const url = match[0].replace(/[.,!?;:]+$/, '');
		if (!URL.canParse(url)) continue;
		if (match.index > position)
			parts.push({ type: 'text', value: message.slice(position, match.index) });
		parts.push({ type: 'link', value: url });
		position = match.index + url.length;
	}

	if (position < message.length) parts.push({ type: 'text', value: message.slice(position) });

	return parts;
}

export function getMessageLinks(message: string): string[] {
	return getMessageParts(message)
		.filter((part) => part.type === 'link')
		.map((part) => part.value);
}
