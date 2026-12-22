import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';

import { refreshAll } from '$app/navigation';

import QueuePage from '../../routes/(protected)/+page.svelte';
import { QUEUE } from '../mock/queue';

vi.mock(import('../../lib/utils/inbox/api'), async (importOriginal) => ({
	...(await importOriginal()),
	getVideoTitle: vi.fn().mockResolvedValue(null)
}));

vi.mock('$app/navigation', () => ({
	refreshAll: vi.fn(),
	afterNavigate: vi.fn(),
	beforeNavigate: vi.fn(),
	onNavigate: vi.fn(),
	goto: vi.fn(),
	invalidate: vi.fn(),
	invalidateAll: vi.fn(),
	disableScrollHandling: vi.fn(),
	preloadData: vi.fn(),
	preloadCode: vi.fn(),
	pushState: vi.fn(),
	replaceState: vi.fn()
}));

type Request = Omit<(typeof QUEUE.pageRequests)[number], 'status' | 'position'> & {
	status: 'waiting' | 'deferred' | 'active' | 'completed' | 'deleted';
	position: number | null;
};
const warning = 'В текущей очереди остались незавершённые заказы.';

function renderPage(requests: Request[]) {
	return render(QueuePage, {
		data: {
			user: null,
			donations: [],
			queue: { id: 1, userId: 1, title: null, description: null, publicId: '00000000-0000-4000-8000-000000000001', createdAt: QUEUE.newerDate },
			requests: requests.map((request) => ({ ...request, isUrgent: false }))
		},
		params: {},
		form: null
	});
}

async function openMenu(screen: ReturnType<typeof renderPage>) {
	await screen.getByRole('button', { name: 'Меню пользователя' }).click();

	return screen.getByRole('menuitem', { name: 'Новая очередь' });
}

beforeEach(() => {
	document.body.style.paddingLeft = '46px';
	vi.mocked(refreshAll).mockResolvedValue(undefined);
});
afterEach(() => {
	document.body.style.removeProperty('padding-left');
	vi.restoreAllMocks();
	vi.clearAllMocks();
	vi.unstubAllGlobals();
});

describe('создание новой очереди на странице', () => {
	it('блокирует пункт для очереди без заказов', async () => {
		const screen = renderPage([]);
		await expect.element(await openMenu(screen)).toHaveAttribute('data-disabled');
	});
	it.each(['completed', 'deleted'] as const)(
		'не показывает предупреждение для статуса %s',
		async (status) => {
			const screen = renderPage([{ ...QUEUE.pageRequests[0], status }]);
			await (await openMenu(screen)).click();
			await expect.element(screen.getByRole('dialog')).toBeVisible();
			await expect.element(screen.getByText(warning)).not.toBeInTheDocument();
		}
	);
	it.each(['waiting', 'deferred', 'active'] as const)(
		'показывает предупреждение для статуса %s',
		async (status) => {
			const screen = renderPage([{ ...QUEUE.pageRequests[0], status }]);
			await (await openMenu(screen)).click();
			await expect.element(screen.getByText(warning)).toBeVisible();
		}
	);
	it('отмена закрывает окно без запроса', async () => {
		const fetchMock = vi.fn();
		vi.stubGlobal('fetch', fetchMock);
		const screen = renderPage(QUEUE.pageRequests);
		await (await openMenu(screen)).click();
		await screen.getByRole('button', { name: 'Отмена' }).click();
		await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
		expect(fetchMock).not.toHaveBeenCalledWith('/api/queues', expect.anything());
	});
	it('блокирует пункт во время запроса и обновляет данные после успеха', async () => {
		let resolve!: (response: Response) => void;
		const fetchMock = vi.fn(
			() =>
				new Promise<Response>((done) => {
					resolve = done;
				})
		);
		vi.stubGlobal('fetch', fetchMock);
		const screen = renderPage(QUEUE.pageRequests);
		await (await openMenu(screen)).click();
		await screen.getByRole('button', { name: 'Создать', exact: true }).click();
		expect(fetchMock).toHaveBeenCalledWith('/api/queues', { method: 'POST' });
		await expect.element(await openMenu(screen)).toHaveAttribute('data-disabled');
		resolve(new Response(null, { status: 200 }));
		await expect.poll(() => vi.mocked(refreshAll).mock.calls.length).toBe(1);
	});
	it('выводит ошибку и снова разрешает создание', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network')));
		const screen = renderPage(QUEUE.pageRequests);
		await (await openMenu(screen)).click();
		await screen.getByRole('button', { name: 'Создать', exact: true }).click();
		await expect.poll(() => log.mock.calls.length).toBe(1);
		await expect.element(await openMenu(screen)).not.toHaveAttribute('data-disabled');
		expect(refreshAll).not.toHaveBeenCalled();
	});
});
