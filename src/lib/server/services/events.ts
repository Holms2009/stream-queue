type Subscriber = (event: string) => void;
type PresenceHandlers = { onFirst: () => void; onLast: () => void };

const connections = new Map<string, Set<Subscriber>>();
const encoder = new TextEncoder();

export function publishEvent(channel: string, type: string, data: unknown) {
	const event = `data: ${JSON.stringify({ type, data })}\n\n`;

	for (const send of connections.get(channel) ?? []) send(event);
}

export function createEventStream(
	channel: string,
	signal: AbortSignal,
	presence?: PresenceHandlers
) {
	let close = () => {};

	const stream = new ReadableStream<Uint8Array>({
		start(controller) {
			let closed = false;
			const subscribers = connections.get(channel) ?? new Set<Subscriber>();
			const first = subscribers.size === 0;
			const send: Subscriber = (event) => {
				if (closed) return;
				try {
					controller.enqueue(encoder.encode(event));
				} catch {
					close();
				}
			};

			subscribers.add(send);
			connections.set(channel, subscribers);

			const heartbeat = setInterval(() => send(': keep-alive\n\n'), 20000);

			close = () => {
				if (closed) return;

				closed = true;

				clearInterval(heartbeat);
				signal.removeEventListener('abort', close);
				subscribers.delete(send);

				if (subscribers.size === 0) {
					connections.delete(channel);
					presence?.onLast();
				}

				try {
					controller.close();
				} catch {
					/* поток уже закрыт */
				}
			};

			signal.addEventListener('abort', close, { once: true });

			if (signal.aborted) {
				close();
			} else {
				send(': connected\n\n');
				if (first) presence?.onFirst();
			}
		},

		cancel() {
			close();
		}
	});

	return new Response(stream, {
		headers: {
			'Content-Type': 'text/event-stream; charset=utf-8',
			'Cache-Control': 'no-cache, no-transform',
			'X-Accel-Buffering': 'no'
		}
	});
}
