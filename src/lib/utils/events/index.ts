import { resolve } from '$app/paths';

type EventHandler = (data: unknown) => void;

const listeners = new Map<string, Set<EventHandler>>();
const reconnectListeners = new Set<() => void>();
const connectListeners = new Set<() => void>();
let isConnected = false;

export function subscribeToEvent(type: string, handler: EventHandler) {
	const handlers = listeners.get(type) ?? new Set<EventHandler>();

	handlers.add(handler);
	listeners.set(type, handlers);

	return () => {
		handlers.delete(handler);
		if (handlers.size === 0) listeners.delete(type);
	};
}

export function onEventsReconnect(handler: () => void) {
	reconnectListeners.add(handler);

	return () => {
		reconnectListeners.delete(handler);
	};
}

export function onEventsConnect(handler: () => void) {
	connectListeners.add(handler);
	if (isConnected) handler();
	return () => {
		connectListeners.delete(handler);
	};
}

export function connectEvents() {
	const source = new EventSource(resolve('/api/events'));
	let connected = false;

	source.onopen = () => {
		isConnected = true;
		for (const listener of connectListeners) listener();
		if (connected) for (const listener of reconnectListeners) listener();

		connected = true;
	};
	source.onerror = () => {
		isConnected = false;
	};

	source.onmessage = (message) => {
		const event: unknown = JSON.parse(message.data);

		if (
			!event ||
			typeof event !== 'object' ||
			!('type' in event) ||
			typeof event.type !== 'string' ||
			!('data' in event)
		) {
			return;
		}

		for (const handler of listeners.get(event.type) ?? []) {
			handler(event.data);
		}
	};

	return () => {
		isConnected = false;
		source.close();
	};
}
