import { error, fail, redirect } from '@sveltejs/kit';
import { z } from 'zod';

import { resolve } from '$app/paths';

import { getDonationAlertsDonations } from '@db/actions/donation-alerts';
import { getLatestQueueWithRequests } from '@db/actions/queue';
import { createRequest } from '@server/request';

import type { AppErrors } from '../../lib/utils/errors';
import { createRequestSchema, requestIdSchema } from '../../lib/utils/request/validation';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, depends }) => {
	if (!locals.session) redirect(303, resolve('/login'));
	depends('app:donations');

	const [data, donations] = await Promise.all([
		getLatestQueueWithRequests(locals.session.userId),
		getDonationAlertsDonations(locals.session.userId)
	]);

	if (!data) error(500, 'Не удалось найти очередь');

	return { ...data, donations };
};

export const actions = {
	addRequest: async ({ locals, request }) => {
		if (!locals.session) redirect(303, resolve('/login'));

		const formData = await request.formData();
		const url = formData.get('url');
		const urgency = formData.get('isUrgent');
		const isUrgent = urgency === null ? false : urgency === 'on' ? true : urgency;
		const queueId = formData.get('queueId');
		const parsedQueueId = requestIdSchema.safeParse(
			typeof queueId === 'string' ? Number(queueId) : NaN
		);

		if (!parsedQueueId.success) {
			const fields = createRequestSchema.safeParse({
				title: formData.get('title'),
				viewerName: formData.get('viewerName'),
				...(urgency === null ? {} : { isUrgent }),
				...(url === null ? {} : { url })
			});

			if (!fields.success)
				return fail(400, { status: 'invalid' as const, errors: z.flattenError(fields.error) });

			return fail(404, {
				status: 'error' as const,
				errors: {
					formErrors: ['Очередь не найдена. Обновите страницу.'],
					fieldErrors: {}
				} satisfies AppErrors
			});
		}

		try {
			const result = await createRequest({
				userId: locals.session.userId,
				queueId: parsedQueueId.data,
				input: {
					title: formData.get('title'),
					viewerName: formData.get('viewerName'),
					...(urgency === null ? {} : { isUrgent }),
					...(url === null ? {} : { url })
				}
			});

			if (!result.success) {
				if (result.reason === 'invalid') {
					return fail(400, { status: 'invalid' as const, errors: result.errors });
				}

				return fail(404, {
					status: 'error' as const,
					errors: {
						formErrors: ['Очередь не найдена. Обновите страницу.'],
						fieldErrors: {}
					} satisfies AppErrors
				});
			}

			return { status: 'success' as const };
		} catch (error) {
			console.error('Ошибка добавления заказа:', error);

			return fail(500, {
				status: 'error' as const,
				errors: {
					formErrors: ['Не удалось добавить заказ. Попробуйте позже.'],
					fieldErrors: {}
				} satisfies AppErrors
			});
		}
	}
} satisfies Actions;
