import { z } from 'zod';

export const queueIdSchema = z.coerce.number().int().positive().max(2_147_483_647);
export const publicQueueIdSchema = z.uuid();
export const queuePublicationSchema = z.object({
	title: z.string().trim().min(1, 'Введите название очереди'),
	description: z.string().trim().nullable()
});
