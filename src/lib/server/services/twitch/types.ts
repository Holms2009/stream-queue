import type { z } from 'zod';

import type { TSourceStop } from '../sources/types';
import type { twitchRedemptionSchema, twitchRevocationSchema } from './validation';

export type TTwitchRedemption = z.infer<typeof twitchRedemptionSchema>;
export type TTwitchRevocation = z.infer<typeof twitchRevocationSchema>['payload']['subscription'];

export type TTwitchEventSubHandlers = {
	signal: AbortSignal;
	subscribe: (sessionId: string) => Promise<void>;
	onRedemption: (event: TTwitchRedemption) => Promise<void>;
	onRevocation: (subscription: TTwitchRevocation) => Promise<boolean>;
	onError: (error: unknown) => void;
};

export type TTwitchEventSubReady = TSourceStop | null;
