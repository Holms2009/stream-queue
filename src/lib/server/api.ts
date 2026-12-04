import type { RequestEvent } from '@sveltejs/kit';

import type { TSession } from '@db/types';

type Options = { json?: boolean; requireJsonContentType?: boolean; invalidJsonError?: string };

export function withApiRequest(
	handler: (event: RequestEvent, session: TSession, input: unknown) => Promise<Response>,
	options: Options = {}
) {
	return async (event: RequestEvent): Promise<Response> => {
		const { session } = event.locals;

		if (!session) return Response.json({ error: 'Требуется авторизация.' }, { status: 401 });

		if (
			options.requireJsonContentType &&
			event.request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !==
				'application/json'
		) {
			return Response.json({ error: 'Некорректный формат запроса.' }, { status: 415 });
		}

		let input: unknown;

		if (options.json) {
			try {
				input = await event.request.json();
			} catch {
				return Response.json(
					{ error: options.invalidJsonError ?? 'Некорректные данные запроса.' },
					{ status: 400 }
				);
			}
		}

		return await handler(event, session, input);
	};
}
