import { getYouTubeVideoTitle } from '@server/services/youtube';
import { withApiRequest } from '@server/api';
import { youtubeVideoIdSchema } from '../../../../lib/utils/youtube/validation';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = withApiRequest(async (_event, _session, input) => {
	const parsed = youtubeVideoIdSchema.safeParse(input);

	if (!parsed.success) return Response.json({ error: 'Некорректная ссылка.' }, { status: 400 });

	const title = await getYouTubeVideoTitle(parsed.data.videoId);

	console.log('ACTION: ', title);

	if (!title) return Response.json({ error: 'Не удалось получить название.' }, { status: 502 });

	return Response.json({ title });
}, { json: true });
