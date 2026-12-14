import { afterEach, describe, expect, it, vi } from 'vitest';

import { createEventStream, publishEvent } from '@server/services/events';

const controllers: AbortController[] = [];
const decoder = new TextDecoder();

function openStream(channel: string, presence?: Parameters<typeof createEventStream>[2]) {
	const controller = new AbortController();
	controllers.push(controller);
	const response = createEventStream(channel, controller.signal, presence);

	if (!response.body) throw new Error('Поток событий отсутствует');

	return { controller, reader: response.body.getReader() };
}

async function read(reader: ReadableStreamDefaultReader<Uint8Array>) {
	const { value, done } = await reader.read();

	if (done) throw new Error('Поток событий закрыт');

	return decoder.decode(value);
}

afterEach(() => {
	for (const controller of controllers) controller.abort();
	controllers.length = 0;
});

describe('каналы SSE', () => {
	it('изолирует личные события и события разных очередей', async () => {
		const user = openStream('user:1');
		const firstQueue = openStream('queue:1');
		const secondQueue = openStream('queue:2');

		for (const stream of [user, firstQueue, secondQueue]) await read(stream.reader);

		publishEvent('user:1', 'donation-alerts:donation', { message: 'Личный донат' });
		publishEvent('queue:1', 'queue:updated', null);
		publishEvent('queue:2', 'queue:updated', null);

		for (const channel of ['user:1', 'queue:1', 'queue:2']) {
			publishEvent(channel, 'test:end', null);
		}

		expect(await read(user.reader)).toBe(
			'data: {"type":"donation-alerts:donation","data":{"message":"Личный донат"}}\n\n'
		);
		expect(await read(user.reader)).toBe('data: {"type":"test:end","data":null}\n\n');

		for (const stream of [firstQueue, secondQueue]) {
			expect(await read(stream.reader)).toBe('data: {"type":"queue:updated","data":null}\n\n');
			expect(await read(stream.reader)).toBe('data: {"type":"test:end","data":null}\n\n');
		}
	});

	it('вызывает обработчики только при первом подключении и последнем отключении', async () => {
		const presence = { onFirst: vi.fn(), onLast: vi.fn() };
		const first = openStream('user:1', presence);
		const second = openStream('user:1', presence);
		await read(first.reader);
		await read(second.reader);

		expect(presence.onFirst).toHaveBeenCalledTimes(1);

		await first.reader.cancel();
		expect(presence.onLast).not.toHaveBeenCalled();

		second.controller.abort();
		expect(presence.onLast).toHaveBeenCalledTimes(1);
		expect(await second.reader.read()).toEqual({ value: undefined, done: true });

		second.controller.abort();
		expect(presence.onLast).toHaveBeenCalledTimes(1);

		const replacement = openStream('user:1', presence);
		expect(presence.onFirst).toHaveBeenCalledTimes(2);
		replacement.controller.abort();
		expect(presence.onLast).toHaveBeenCalledTimes(2);
	});
});
