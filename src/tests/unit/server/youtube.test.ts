import { afterEach, describe, expect, it, vi } from 'vitest';

import { getYouTubeVideoTitle } from '@server/services/youtube';

describe('getYouTubeVideoTitle', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});

	it('возвращает название, полученное от YouTube', async () => {
		const fetchMock = vi.fn().mockResolvedValue(Response.json({ title: 'Название ролика' }));
		vi.stubGlobal('fetch', fetchMock);

		const result = await getYouTubeVideoTitle('aaaaaaaaaaa');

		expect(result).toBe('Название ролика');
		const requestedUrl = fetchMock.mock.calls[0][0] as URL;
		expect(requestedUrl.origin + requestedUrl.pathname).toBe('https://www.youtube.com/oembed');
		expect(requestedUrl.searchParams.get('url')).toBe(
			'https://www.youtube.com/watch?v=aaaaaaaaaaa'
		);
	});

	it.each([
		{ response: new Response(null, { status: 404 }) },
		{ response: Response.json({ title: 42 }) },
		{ response: new Response('invalid json') }
	])('возвращает null при ошибке или некорректном ответе', async ({ response }) => {
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
		expect(await getYouTubeVideoTitle('bbbbbbbbbbb')).toBeNull();
	});

	it('возвращает null при тайм-ауте', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(
				(_url: URL, options: RequestInit) =>
					new Promise((_resolve, reject) => {
						options.signal?.addEventListener('abort', () => reject(options.signal?.reason));
					})
			)
		);
		expect(await getYouTubeVideoTitle('ccccccccccc')).toBeNull();
	}, 10000);

	it('использует кеш и повторяет запрос после истечения срока', async () => {
		vi.useFakeTimers();
		const fetchMock = vi.fn().mockResolvedValue(Response.json({ title: 'Название ролика' }));
		vi.stubGlobal('fetch', fetchMock);

		expect(await getYouTubeVideoTitle('ddddddddddd')).toBe('Название ролика');
		expect(await getYouTubeVideoTitle('ddddddddddd')).toBe('Название ролика');
		expect(fetchMock).toHaveBeenCalledTimes(1);

		vi.advanceTimersByTime(60 * 60 * 1000);
		fetchMock.mockResolvedValue(Response.json({ title: 'Новое название' }));
		expect(await getYouTubeVideoTitle('ddddddddddd')).toBe('Новое название');
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});
});
