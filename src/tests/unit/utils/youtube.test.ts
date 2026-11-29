import { describe, expect, it } from 'vitest';

import { getYouTubeVideoId } from '../../../lib/utils/youtube';

describe('getYouTubeVideoId', () => {
	it.each([
		'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
		'https://youtube.com/watch?list=playlist&v=dQw4w9WgXcQ&t=10',
		'https://youtu.be/dQw4w9WgXcQ?t=10'
	])('извлекает ID из ссылки %s', (url) => {
		expect(getYouTubeVideoId(url)).toBe('dQw4w9WgXcQ');
	});

	it.each([
		'https://www.youtube.com/shorts/dQw4w9WgXcQ',
		'https://example.com/watch?v=dQw4w9WgXcQ',
		'https://youtube.com.example.com/watch?v=dQw4w9WgXcQ',
		'https://youtu.be/invalid'
	])('не распознаёт ссылку %s', (url) => {
		expect(getYouTubeVideoId(url)).toBeNull();
	});
});
