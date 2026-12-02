import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) error(401, 'Требуется авторизация');

	return { email: locals.user.email, emailVerified: locals.user.emailVerified };
};
