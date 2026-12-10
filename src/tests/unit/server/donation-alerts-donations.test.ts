import { beforeEach, describe, expect, it, vi } from 'vitest';

import { startDonationAlertsDonations } from '@server/services/donation-alerts/donations';

const state = vi.hoisted(() => ({
	events: {} as Record<string, (...args: never[]) => void>,
	checkpoint: null as string | null,
	stored: new Set<string>(),
	request: vi.fn()
}));

vi.mock('centrifuge', () => ({
	default: class {
		setToken() {}
		on() {}
		subscribe(_channel: string, events: typeof state.events) {
			state.events = events;
		}
		connect() {}
		disconnect() {}
	}
}));
vi.mock('@db', () => ({
	db: { transaction: (callback: (tx: object) => unknown) => callback({}) }
}));
vi.mock('@db/actions/user', () => ({ getUserByID: vi.fn() }));
vi.mock('@db/actions/donation-alerts', () => ({
	getDonationAlertsAccount: vi.fn(() => ({ accountId: '42', lastDonationId: state.checkpoint })),
	updateDonationAlertsAccount: vi.fn((_user: number, fields: { lastDonationId: string }) => {
		state.checkpoint = fields.lastDonationId;
	}),
	insertDonationAlertsDonation: vi.fn((donation: { donationId: string }) => {
		if (state.stored.has(donation.donationId)) return null;
		state.stored.add(donation.donationId);
		return donation;
	})
}));
vi.mock('@server/services/donation-alerts', () => ({
	getDonationAlertsAccessToken: vi.fn(async () => 'token')
}));
vi.mock('@server/services/donation-alerts/api', () => ({
	DonationAlertsError: class extends Error {},
	getDonationAlertsProfile: vi.fn(async () => ({
		id: '42',
		name: 'streamer',
		socketConnectionToken: 'socket'
	})),
	requestDonationAlertsApi: (...args: unknown[]) => state.request(...args)
}));

function donation(id: number) {
	return {
		id,
		username: 'viewer',
		message: 'Сообщение доната',
		amount: 100,
		currency: 'RUB',
		created_at: '2026-01-01 10:00:00'
	};
}

function page(ids: number[], currentPage = 1, lastPage = 1) {
	return { data: ids.map(donation), meta: { current_page: currentPage, last_page: lastPage } };
}

describe('приём донатов DonationAlerts', () => {
	beforeEach(() => {
		state.events = {};
		state.checkpoint = null;
		state.stored.clear();
		state.request.mockReset();
	});

	it('не импортирует старую историю при первом подключении', async () => {
		state.request.mockResolvedValue(page([10, 9]));
		const close = await startDonationAlertsDonations(1, vi.fn());
		state.events.subscribe();
		await vi.waitFor(() => expect(state.checkpoint).toBe('10'));
		expect([...state.stored]).toEqual([]);
		await close();
	});

	it('после первоначально пустой истории восстанавливает новые донаты', async () => {
		state.request.mockResolvedValueOnce(page([])).mockResolvedValueOnce(page([11]));
		const close = await startDonationAlertsDonations(1, vi.fn());
		state.events.subscribe();
		await vi.waitFor(() => expect(state.checkpoint).toBe(''));
		state.events.subscribe();
		await vi.waitFor(() => expect(state.checkpoint).toBe('11'));
		expect([...state.stored]).toEqual(['11']);
		await close();
	});

	it('пропускает пустой донат и продвигает контрольную точку', async () => {
		state.checkpoint = '10';
		state.request.mockResolvedValue(page([10]));
		const notify = vi.fn();
		const close = await startDonationAlertsDonations(1, notify);
		state.events.subscribe();
		state.events.publish({ data: { ...donation(11), message: '' } } as never);
		await vi.waitFor(() => expect(state.checkpoint).toBe('11'));
		expect(state.stored.has('11')).toBe(false);
		expect(notify).not.toHaveBeenCalled();
		await close();
	});

	it('загружает страницы до контрольного доната, отсекает старые и дубли', async () => {
		state.checkpoint = '10';
		state.stored.add('12');
		state.request
			.mockResolvedValueOnce(page([13, 12], 1, 2))
			.mockResolvedValueOnce(page([11, 10, 9], 2, 2));
		const notify = vi.fn();
		const close = await startDonationAlertsDonations(1, notify);
		state.events.subscribe();
		await vi.waitFor(() => expect(state.checkpoint).toBe('13'));
		expect([...state.stored].sort()).toEqual(['11', '12', '13']);
		expect(notify).toHaveBeenCalledTimes(2);
		expect(state.request).toHaveBeenCalledTimes(2);
		await close();
	});

	it('не продвигает точку при ошибке восстановления и сохраняет пришедший донат', async () => {
		state.checkpoint = '10';
		let rejectPage!: (error: Error) => void;
		state.request.mockReturnValue(
			new Promise((_resolve, reject) => {
				rejectPage = reject;
			})
		);
		const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
		const close = await startDonationAlertsDonations(1, vi.fn());
		state.events.subscribe();
		await vi.waitFor(() => expect(state.request).toHaveBeenCalled());
		state.events.publish({ data: donation(11) } as never);
		rejectPage(new Error('offline'));
		await vi.waitFor(() => expect(state.stored.has('11')).toBe(true));
		expect(state.checkpoint).toBe('10');
		await close();
		errorLog.mockRestore();
	});
});
