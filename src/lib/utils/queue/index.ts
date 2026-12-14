import type { TQueue, TRequest } from '@db/types';
import type { countQueueRequests } from '@utils/request';

export type TPublicQueue = Pick<TQueue, 'title' | 'description'> & {
	activeRequest: TRequest | null;
	waitingRequests: TRequest[];
	deferredRequests: TRequest[];
	counters: ReturnType<typeof countQueueRequests>;
};
