import { z } from 'zod';

export const deleteDonationSchema = z.object({
	id: z.number().int().positive().max(2_147_483_647)
});

export const createDonationRequestsSchema = deleteDonationSchema.extend({
	queueId: z.number().int().positive().max(2_147_483_647),
	useVideoTitles: z.boolean(),
	links: z.array(z.object({ url: z.url().max(2048), title: z.string().nullable(), isUrgent: z.boolean() })).min(1)
});
