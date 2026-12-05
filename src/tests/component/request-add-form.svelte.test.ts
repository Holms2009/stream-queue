import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';

import RequestAddForm from '../../lib/components/organisms/request-add-form/index.svelte';

const videoUrl = 'https://youtu.be/dQw4w9WgXcQ';
const videoTitle = 'Название ролика';
const titlePlaceholder = 'Клип, игра или другой заказ';

function titleResponse() {
	return Response.json({ title: videoTitle });
}

function getSubmittedData(fetchMock: ReturnType<typeof vi.fn>): FormData {
	const call = fetchMock.mock.calls.find(([url]) => String(url).includes('?/addRequest'));
	if (!call) throw new Error('Форма не отправлена');
	return (call[1] as RequestInit).body as FormData;
}

describe('название YouTube в форме заказа', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('передаёт признак срочности при создании заказа', async () => {
		const fetchMock = vi.fn(() => new Promise<Response>(() => {}));
		vi.stubGlobal('fetch', fetchMock);
		const screen = render(RequestAddForm, { queueId: 1 });
		await screen.getByPlaceholder(titlePlaceholder).fill('Срочный заказ');
		await screen.getByPlaceholder('Ник зрителя').fill('Зритель');
		await screen.getByText('Срочный', { exact: true }).click();
		await screen.getByRole('button', { name: 'Добавить' }).click();
		await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
		expect(getSubmittedData(fetchMock).get('isUrgent')).toBe('on');
	});

	it('запрашивает название по ID, но не запрашивает для текста и Shorts', async () => {
		const fetchMock = vi.fn().mockResolvedValue(titleResponse());
		vi.stubGlobal('fetch', fetchMock);
		const screen = render(RequestAddForm, { queueId: 1 });
		const input = screen.getByPlaceholder(titlePlaceholder);

		await input.fill('Обычный заказ');
		await input.fill('https://youtube.com/shorts/dQw4w9WgXcQ');
		expect(fetchMock).not.toHaveBeenCalled();
		await input.fill(videoUrl);
		await expect.element(screen.getByText(videoTitle, { exact: true })).toBeVisible();
		expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
			'/api/youtube/title',
			expect.objectContaining({ method: 'POST', body: JSON.stringify({ videoId: 'dQw4w9WgXcQ' }) })
		);
	});

	it.each([true, false])(
		'отправляет название и ссылку при состоянии чекбокса %s',
		async (checked) => {
			const fetchMock = vi.fn((url: string) =>
				url === '/api/youtube/title'
					? Promise.resolve(titleResponse())
					: new Promise<Response>(() => {})
			);
			vi.stubGlobal('fetch', fetchMock);
			const screen = render(RequestAddForm, { queueId: 1 });
			await screen.getByPlaceholder(titlePlaceholder).fill(videoUrl);
			const checkbox = screen.getByRole('checkbox', { name: 'Использовать название ролика' });
			await expect.element(checkbox).toBeChecked();
			if (!checked) await screen.getByText('Использовать название ролика', { exact: true }).click();
			await screen.getByPlaceholder('Ник зрителя').fill('Зритель');
			await screen.getByRole('button', { name: 'Добавить' }).click();
			await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
			const data = getSubmittedData(fetchMock);
			expect(data.get('title')).toBe(checked ? videoTitle : videoUrl);
			expect(data.get('url')).toBe(videoUrl);
		}
	);

	it('не показывает устаревший ответ после изменения поля', async () => {
		let respond!: (response: Response) => void;
		vi.stubGlobal(
			'fetch',
			vi.fn(
				() =>
					new Promise<Response>((resolve) => {
						respond = resolve;
					})
			)
		);
		const screen = render(RequestAddForm, { queueId: 1 });
		const input = screen.getByPlaceholder(titlePlaceholder);
		await input.fill(videoUrl);
		await input.fill('Другое название');
		const json = vi.fn().mockResolvedValue({ title: videoTitle });
		respond({ ok: true, json } as unknown as Response);
		await vi.waitFor(() => expect(json).toHaveBeenCalledOnce());
		await expect.element(screen.getByText(videoTitle, { exact: true })).not.toBeInTheDocument();
		await expect.element(input).toHaveValue('Другое название');
	});

	it.each(['ошибка', 'ожидание'])(
		'позволяет отправить ссылку при состоянии «%s»',
		async (state) => {
			const fetchMock = vi.fn((url: string) => {
				if (url !== '/api/youtube/title') return new Promise<Response>(() => {});
				return state === 'ошибка'
					? Promise.resolve(new Response(null, { status: 502 }))
					: new Promise<Response>(() => {});
			});
			vi.stubGlobal('fetch', fetchMock);
			const screen = render(RequestAddForm, { queueId: 1 });
			await screen.getByPlaceholder(titlePlaceholder).fill(videoUrl);
			await screen.getByPlaceholder('Ник зрителя').fill('Зритель');
			await screen.getByRole('button', { name: 'Добавить' }).click();
			await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
			const data = getSubmittedData(fetchMock);
			expect(data.get('title')).toBe(videoUrl);
			expect(data.get('url')).toBe(videoUrl);
		}
	);
});
