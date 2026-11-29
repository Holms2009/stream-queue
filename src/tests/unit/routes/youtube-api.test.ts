import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getYouTubeVideoTitle } from '@server/services/youtube';
import { POST } from '../../../routes/api/youtube/title/+server';

vi.mock('@server/services/youtube', () => ({ getYouTubeVideoTitle: vi.fn() }));

function event(body: string, authorized = true) {
	return {
		locals: { session: authorized ? { userId: 1 } : null },
		request: new Request('http://localhost/api/youtube/title', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body
		})
	} as Parameters<typeof POST>[0];
}

describe('API получения названия YouTube', () => {
	beforeEach(() => vi.resetAllMocks());

	it('возвращает название по корректному ID', async () => {
		vi.mocked(getYouTubeVideoTitle).mockResolvedValue('Название ролика');
		const response = await POST(event(JSON.stringify({ videoId: 'dQw4w9WgXcQ' })));
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ title: 'Название ролика' });
		expect(getYouTubeVideoTitle).toHaveBeenCalledExactlyOnceWith('dQw4w9WgXcQ');
	});

	it('отклоняет запрос без сессии', async () => {
		expect((await POST(event('{}', false))).status).toBe(401);
		expect(getYouTubeVideoTitle).not.toHaveBeenCalled();
	});

	it.each([
		'{',
		'{}',
		JSON.stringify({ videoId: 'короткий' }),
		JSON.stringify({ videoId: 'dQw4w9WgXc?' })
	])('отклоняет некорректные данные %s', async (body) => {
		expect((await POST(event(body))).status).toBe(400);
		expect(getYouTubeVideoTitle).not.toHaveBeenCalled();
	});

	it('возвращает ошибку при недоступности YouTube', async () => {
		vi.mocked(getYouTubeVideoTitle).mockResolvedValue(null);
		expect(
			(await POST(event(JSON.stringify({ videoId: 'dQw4w9WgXcQ' })))).status
		).toBe(502);
	});
});
