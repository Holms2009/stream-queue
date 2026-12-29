import { afterEach, describe, expect, it, vi } from 'vitest';
import { resendEmailVerification } from '@server/auth/email-verification';
import { POST } from '../../../routes/api/email-verification/+server';
import { load } from '../../../routes/(protected)/settings/+page.server';

vi.mock('@server/auth/email-verification', () => ({ resendEmailVerification: vi.fn() }));
vi.mock('@db/actions/widget', () => ({ getWidgetKey: vi.fn() }));

afterEach(() => {
	vi.restoreAllMocks();
	vi.clearAllMocks();
});

describe('загрузчик настроек', () => {
	it('возвращает почту, статус и токены виджетов текущего пользователя', async () => {
		const event = { locals: { user: { id: 1, email: 'user@example.com', emailVerified: true } } } as unknown as Parameters<typeof load>[0];
		expect(await load(event)).toEqual({
			email: 'user@example.com',
			emailVerified: true,
			twitchConnection: {
				status: 'connected',
				name: 'streamer',
				rewards: [
					{ id: '1', title: 'Заказать песню', cost: 1000 },
					{ id: '2', title: 'Посмотреть клип', cost: 2500 },
					{ id: '3', title: 'Выбрать игру', cost: 5000 }
				],
				trackedRewardIds: ['1']
			},
			widgetTokens: { 'request-counter': null }
		});
	});

	it('отклоняет запрос без пользователя', async () => {
		const event = { locals: { user: null } } as unknown as Parameters<typeof load>[0];
		await expect(load(event)).rejects.toEqual(expect.objectContaining({ status: 401 }));
	});
});

describe('API повторной отправки подтверждения', () => {
	it('отклоняет запрос без сессии', async () => {
		const event = { locals: { session: null }, url: new URL('https://example.com/api/email-verification') } as unknown as Parameters<typeof POST>[0];
		expect((await POST(event)).status).toBe(401);
		expect(resendEmailVerification).not.toHaveBeenCalled();
	});

	it.each(['sent', 'already_verified'] as const)('возвращает результат %s и передаёт пользователя и адрес сайта', async (status) => {
		vi.mocked(resendEmailVerification).mockResolvedValueOnce(status);
		const event = { locals: { session: { userId: 7 } }, url: new URL('https://example.com/api/email-verification') } as unknown as Parameters<typeof POST>[0];
		const response = await POST(event);
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ status });
		expect(resendEmailVerification).toHaveBeenCalledExactlyOnceWith(7, 'https://example.com');
	});

	it('возвращает 404, если пользователь не найден', async () => {
		vi.mocked(resendEmailVerification).mockResolvedValueOnce('not_found');
		const event = { locals: { session: { userId: 7 } }, url: new URL('https://example.com/api/email-verification') } as unknown as Parameters<typeof POST>[0];
		expect((await POST(event)).status).toBe(404);
	});

	it('возвращает ошибку, если отправка не удалась', async () => {
		vi.mocked(resendEmailVerification).mockRejectedValueOnce(new Error('mail error'));
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const event = { locals: { session: { userId: 7 } }, url: new URL('https://example.com/api/email-verification') } as unknown as Parameters<typeof POST>[0];
		expect((await POST(event)).status).toBe(500);
	});
});
