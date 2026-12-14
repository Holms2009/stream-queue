import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addQueue } from '@db/actions/queue';
import { POST } from '../../../routes/api/queues/+server';

vi.mock('@db/actions/queue', () => ({ addQueue: vi.fn() }));

function event(userId: number | null) {
	return { locals: { session: userId === null ? null : { userId } } } as Parameters<typeof POST>[0];
}

describe('API создания очереди', () => {
	beforeEach(() => vi.resetAllMocks());
	it('создаёт очередь пользователя из сессии', async () => {
		vi.mocked(addQueue).mockResolvedValue({
			id: 1,
			userId: 42,
			title: null,
			description: null,
			publicId: '00000000-0000-4000-8000-000000000001',
			createdAt: new Date()
		});
		const response = await POST(event(42));
		expect(response.status).toBe(200);
		expect(addQueue).toHaveBeenCalledExactlyOnceWith(42);
	});
	it('отклоняет пользователя без сессии', async () => {
		expect((await POST(event(null))).status).toBe(401);
		expect(addQueue).not.toHaveBeenCalled();
	});
	it('возвращает ошибку при сбое базы', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.mocked(addQueue).mockRejectedValue(new Error('DB'));
		expect((await POST(event(42))).status).toBe(500);
		log.mockRestore();
	});
});
