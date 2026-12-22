import { afterEach, describe, expect, it, vi } from 'vitest';

import { sendChatMessage } from '@server/chat';
import { sendTwitchMessage } from '@server/services/twitch';

vi.mock('@server/services/twitch', () => ({ sendTwitchMessage: vi.fn() }));

describe('отправка в подключённые чаты', () => {
	afterEach(() => {
		vi.resetAllMocks();
		vi.restoreAllMocks();
	});

	it('исключает неподключённый сервис, сохраняет отказ и не повторяет отправку при исключении', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.mocked(sendTwitchMessage)
			.mockResolvedValueOnce({ status: 'disconnected' })
			.mockResolvedValueOnce({
				status: 'rejected',
				reason: 'Channel is suspended',
				code: 'channel_suspended'
			})
			.mockRejectedValueOnce(new Error('Не удалось получить ответ сервиса'));

		expect(await sendChatMessage(15, 'Текущий заказ')).toEqual([]);
		expect(await sendChatMessage(15, 'Текущий заказ')).toEqual([
			{
				provider: 'twitch',
				name: 'Twitch',
				status: 'rejected',
				reason: 'Channel is suspended',
				code: 'channel_suspended'
			}
		]);
		expect(await sendChatMessage(15, 'Текущий заказ')).toEqual([
			{ provider: 'twitch', name: 'Twitch', status: 'unknown' }
		]);
		expect(sendTwitchMessage).toHaveBeenCalledTimes(3);
		for (let index = 1; index <= 3; index++) {
			expect(sendTwitchMessage).toHaveBeenNthCalledWith(index, 15, 'Текущий заказ');
		}
	});
});
