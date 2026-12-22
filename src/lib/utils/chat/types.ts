export type ChatDeliveryResult =
	| { status: 'sent'; messageId: string }
	| { status: 'disconnected' | 'revoked' | 'rate-limited' | 'unavailable' | 'unknown' }
	| { status: 'invalid' | 'rejected'; reason: string; code?: string };

export type ChatMessageResult = ChatDeliveryResult & { provider: string; name: string };
