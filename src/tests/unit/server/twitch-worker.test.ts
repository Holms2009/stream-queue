import { afterEach, describe, expect, it, vi } from 'vitest';

import { getTwitchAccountUserIds } from '@db/actions/twitch';
import { getTwitchConnection } from '@server/services/twitch';
import { startTwitchValidation } from '@server/services/twitch/worker';

vi.mock('$app/env/private', () => ({
	TWITCH_CLIENT_ID: 'id',
	TWITCH_CLIENT_SECRET: 'secret',
	TWITCH_ENCRYPTION_KEY: 'a'.repeat(64),
	TWITCH_REDIRECT_URI: 'https://example.com/callback'
}));
vi.mock('@db/actions/twitch', () => ({ getTwitchAccountUserIds: vi.fn() }));
vi.mock('@server/services/twitch', () => ({ getTwitchConnection: vi.fn() }));

describe('фоновая проверка Twitch', () => {
	afterEach(() => vi.useRealTimers());

	it('проверяет подключения при запуске и затем каждый час', async () => {
		vi.useFakeTimers();
		vi.mocked(getTwitchAccountUserIds).mockResolvedValue([{ userId: 1 }]);
		vi.mocked(getTwitchConnection).mockResolvedValue({ status: 'connected', name: 'streamer' });
		startTwitchValidation();
		await vi.advanceTimersByTimeAsync(0);
		expect(getTwitchConnection).toHaveBeenCalledTimes(1);
		expect(getTwitchConnection).toHaveBeenCalledWith(1);
		await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
		expect(getTwitchConnection).toHaveBeenCalledTimes(2);
	});
});
