import { z } from 'zod';

export const requestIdSchema = z.number().int().positive().max(2_147_483_647);
export const requestStatusSchema = z.enum([
	'waiting',
	'active',
	'deferred',
	'completed',
	'deleted'
]);
export const requestIdsSchema = z.object({ queueId: requestIdSchema, requestId: requestIdSchema });
export const moveRequestSchema = requestIdsSchema.extend({ position: requestIdSchema });
export const changeRequestUrgencySchema = requestIdsSchema.extend({ isUrgent: z.boolean() });
export const activateRequestSchema = requestIdsSchema.extend({
	activeRequestStatus: z.enum(['completed', 'deferred']).optional()
});

export const createRequestSchema = z.object({
	isUrgent: z.boolean().optional(),
	title: z
		.string({ error: 'Введите название заказа' })
		.trim()
		.min(1, 'Введите название заказа')
		.max(255, 'Название заказа должно содержать не более 255 символов'),
	url: z.url().max(2048).optional(),
	viewerName: z
		.string({ error: 'Введите ник зрителя' })
		.trim()
		.min(1, 'Введите ник зрителя')
		.max(100, 'Ник зрителя должен содержать не более 100 символов')
});

export const requestPositionSchema = z.number().int().positive().nullable().optional();

export const updateRequestStatusesSchema = z.object({
	queueId: requestIdSchema,
	changes: z.array(z.object({
		requestId: requestIdSchema,
		status: requestStatusSchema,
		position: requestPositionSchema
	})).min(1)
});

export type CreateRequestData = z.output<typeof createRequestSchema>;
