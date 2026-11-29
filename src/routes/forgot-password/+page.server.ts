import { fail } from '@sveltejs/kit';
import { z } from 'zod';

import { requestPasswordReset } from '@server/auth/password';
import { passwordResetRequestSchema } from '../../lib/utils/auth/validation';
import type { AppErrors } from '../../lib/utils/errors';
import type { Actions } from './$types';

export const actions = {
	default: async ({ request, url }) => {
		const formData = await request.formData();
		const parsed = passwordResetRequestSchema.safeParse({ email: formData.get('email') });
		if (!parsed.success)
			return fail(400, { status: 'invalid' as const, errors: z.flattenError(parsed.error) });

		try {
			await requestPasswordReset(parsed.data, url.origin);

			return { success: true as const };
		} catch {
			return fail(500, {
				status: 'error' as const,
				errors: {
					formErrors: ['Не удалось отправить запрос. Попробуйте позже.'],
					fieldErrors: {}
				} satisfies AppErrors
			});
		}
	}
} satisfies Actions;
