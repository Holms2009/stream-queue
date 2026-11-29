import { resolve } from '$app/paths';
import { fail, redirect } from '@sveltejs/kit';
import { z } from 'zod';

import { loginUser } from '@server/auth/login';
import { createSession, generateSessionToken, setSessionTokenCookie } from '@server/auth/session';
import { loginSchema } from '../../lib/utils/auth/validation';
import type { AppErrors } from '../../lib/utils/errors';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.session) redirect(303, resolve('/(protected)'));
};

export const actions = {
	default: async ({ request, cookies }) => {
		const formData = await request.formData();
		const parsed = loginSchema.safeParse({
			email: formData.get('email'),
			password: formData.get('password')
		});
		if (!parsed.success)
			return fail(400, { status: 'invalid', errors: z.flattenError(parsed.error) });

		try {
			const result = await loginUser(parsed.data);

			if (!result.success) {
				return fail(401, { status: 'invalid', errors: result.errors });
			}

			const token = generateSessionToken();
			const session = await createSession(token, result.userId);

			setSessionTokenCookie(cookies, token, session.expiresAt);
		} catch {
			return fail(500, {
				status: 'login-error',
				errors: {
					formErrors: ['Не удалось войти. Попробуйте позже.'],
					fieldErrors: {}
				} satisfies AppErrors
			});
		}

		redirect(303, resolve('/(protected)'));
	}
} satisfies Actions;
