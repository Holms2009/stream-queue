import { redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';

import { building } from '$app/env';
import { resolve as resolvePath } from '$app/paths';

import { getUserDataByUserId } from '@db/actions/user';
import { startTwitchValidation } from '@server/services/twitch/worker';
import {
	deleteSessionTokenCookie,
	setSessionTokenCookie,
	validateSessionToken
} from '@server/auth/session';

const GUEST_ROUTES = new Set(['/login', '/register']);
const PUBLIC_ROUTES = new Set([
	'/login',
	'/register',
	'/register/success',
	'/confirm-email',
	'/forgot-password',
	'/reset-password',
	'/widgets/request-counter/[token]',
	'/api/widgets/request-counter/[token]',
	'/queues/[publicId]',
	'/queues/[publicId]/events'
]);

export function init() {
	if (!building) startTwitchValidation();
}

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.session = null;
	event.locals.user = null;

	const token = event.cookies.get('sq_sid');

	if (token !== undefined) {
		const session = token ? await validateSessionToken(token) : null;

		if (!session) {
			deleteSessionTokenCookie(event);
		} else {
			const userData = await getUserDataByUserId(session.userId);

			if (!userData) {
				deleteSessionTokenCookie(event);
			} else {
				event.locals.session = session;
				event.locals.user = {
					id: userData.userId,
					email: userData.email,
					emailVerified: userData.emailVerified,
					isAdmin: userData.isAdmin,
					displayName: userData.displayName,
					avatar: userData.avatar
				};

				setSessionTokenCookie(event.cookies, token, session.expiresAt);
			}
		}
	}

	if (event.route.id && GUEST_ROUTES.has(event.route.id) && event.locals.session) {
		redirect(303, resolvePath('/(protected)'));
	}

	if (
		event.route.id &&
		![
			'/api/events',
			'/api/requests/activate',
			'/api/requests/change-status',
			'/api/youtube/title'
		].includes(event.route.id) &&
		!PUBLIC_ROUTES.has(event.route.id) &&
		!event.locals.session
	) {
		redirect(303, '/login');
	}

	return resolve(event);
};
