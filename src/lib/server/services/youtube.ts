const CACHE_TTL = 60 * 60 * 1000;
const CACHE_LIMIT = 100;
const REQUEST_TIMEOUT = 5000;

const titles = new Map<string, { title: string; expiresAt: number }>();

export async function getYouTubeVideoTitle(videoId: string): Promise<string | null> {
	const cached = titles.get(videoId);

	if (cached && cached.expiresAt > Date.now()) return cached.title;
	if (cached) titles.delete(videoId);

	const url = new URL('https://www.youtube.com/oembed');

	url.searchParams.set('url', `https://www.youtube.com/watch?v=${videoId}`);
	url.searchParams.set('format', 'json');

	try {
		const response = await fetch(url, {
			signal: AbortSignal.timeout(REQUEST_TIMEOUT),
			redirect: 'error'
		});
		const body = await response.text();

		console.info('External API:', { status: response.status, body: body.slice(0, 1000) });

		if (!response.ok) return null;

		const data: unknown = await response.json();

		if (
			!data ||
			typeof data !== 'object' ||
			!('title' in data) ||
			typeof data.title !== 'string' ||
			!data.title.trim()
		) {
			return null;
		}

		if (titles.size >= CACHE_LIMIT) {
			const oldest = titles.keys().next().value;

			if (oldest !== undefined) titles.delete(oldest);
		}

		titles.set(videoId, { title: data.title, expiresAt: Date.now() + CACHE_TTL });

		return data.title;
	} catch {
		return null;
	}
}
