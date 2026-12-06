import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { DATABASE_URL } from '$app/env/private';
import { GET } from '../../routes/api/widgets/request-counter/[token]/+server';

describe('API виджета счётчика заказов', () => {
	it('не возвращает данные по недействительному ключу', async () => {
		const url = new URL(DATABASE_URL);
		if (
			!['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname) ||
			url.port !== '5433' ||
			url.pathname !== '/local'
		)
			throw new Error('Интеграционный тест разрешено запускать только на локальной БД проекта');

		const event = { params: { token: randomBytes(32).toString('hex') } } as Parameters<
			typeof GET
		>[0];
		const response = await GET(event);

		expect(response.status).toBe(404);
		expect(await response.text()).toBe('');
	});
});
