import { getYouTubeVideoTitle } from '@server/services/youtube';
import { youtubeVideoIdSchema } from '../../../../lib/utils/youtube/validation';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.session) return Response.json({ error: 'Требуется авторизация.' }, { status: 401 });

	let input: unknown;

	try {
		input = await request.json();
	} catch {
		return Response.json({ error: 'Некорректные данные запроса.' }, { status: 400 });
	}

	const parsed = youtubeVideoIdSchema.safeParse(input);

	if (!parsed.success) return Response.json({ error: 'Некорректная ссылка.' }, { status: 400 });

	const title = await getYouTubeVideoTitle(parsed.data.videoId);

	console.log('ACTION: ', title);

	if (!title) return Response.json({ error: 'Не удалось получить название.' }, { status: 502 });

	return Response.json({ title });
};
