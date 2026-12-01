import { beforeEach, describe, expect, it, vi } from 'vitest';

import { deleteSession } from '@db/actions/session';
import { deleteSessionTokenCookie } from '@server/auth/session';
import { POST } from '../../../routes/api/logout/+server';
import { SESSION } from '../../mock/session';

vi.mock('@db/actions/session', () => ({ deleteSession: vi.fn() }));
vi.mock('@server/auth/session', () => ({ deleteSessionTokenCookie: vi.fn() }));

function createEvent() {
	return {
		locals: {
			session: { id: SESSION.id, userId: SESSION.user.userId, expiresAt: SESSION.renewedExpiry }
		}
	} as unknown as Parameters<typeof POST>[0];
}

describe('выход из аккаунта', () => {
	beforeEach(() => vi.resetAllMocks());

	it('удаляет текущую сессию и очищает cookie', async () => {
		const event = createEvent();

		const response = await POST(event);
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ success: true });

		expect(deleteSession).toHaveBeenCalledExactlyOnceWith(SESSION.id);
		expect(deleteSessionTokenCookie).toHaveBeenCalledExactlyOnceWith(event);
		expect(vi.mocked(deleteSession).mock.invocationCallOrder[0]).toBeLessThan(
			vi.mocked(deleteSessionTokenCookie).mock.invocationCallOrder[0]
		);
	});

	it('возвращает ошибку и сохраняет cookie при сбое удаления сессии', async () => {
		vi.mocked(deleteSession).mockRejectedValue(new Error(SESSION.databaseError));
		const event = createEvent();

		const response = await POST(event);
		expect(response.status).toBe(500);
		expect(await response.json()).toEqual({ error: 'Не удалось выйти из аккаунта.' });
		expect(deleteSession).toHaveBeenCalledExactlyOnceWith(SESSION.id);
		expect(deleteSessionTokenCookie).not.toHaveBeenCalled();
	});

	it('возвращает 401, если сессии нет', async () => {
		const event = createEvent();
		event.locals.session = null;
		const response = await POST(event);
		expect(response.status).toBe(401);
		expect(deleteSession).not.toHaveBeenCalled();
		expect(deleteSessionTokenCookie).not.toHaveBeenCalled();
	});
});
