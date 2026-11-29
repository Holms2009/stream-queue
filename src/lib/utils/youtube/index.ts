export function getYouTubeVideoId(value: string): string | null {
	const url = new URL(value);

	if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

	let videoId: string | null = null;

	if (
		(url.hostname === 'youtube.com' || url.hostname === 'www.youtube.com') &&
		url.pathname === '/watch'
	) {
		videoId = url.searchParams.get('v');
	} else if (url.hostname === 'youtu.be') {
		videoId = url.pathname.slice(1);
	}

	return videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId) ? videoId : null;
}
