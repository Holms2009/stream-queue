import { redirect } from '@sveltejs/kit';

import { resolve } from '$app/paths';

import { getUsers } from '@db/actions/user';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, resolve('/login'));
	if (!locals.user.isAdmin) redirect(303, resolve('/(protected)'));

	return { users: await getUsers() };
};
