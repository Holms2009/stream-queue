import type { AuthorizationResult } from './types';

export function createServiceAuthorization(
	path: string,
	channel: string,
	onResult: (result: AuthorizationResult) => void
) {
	let authWindow: Window | null = null;
	let authChannel: BroadcastChannel | null = null;

	function close() {
		authChannel?.close();
		authChannel = null;
	}

	function handleMessage(event: MessageEvent<unknown>) {
		if (!authWindow || event.origin !== window.location.origin) return;
		if (
			!event.data ||
			typeof event.data !== 'object' ||
			!('type' in event.data) ||
			event.data.type !== channel ||
			!('result' in event.data)
		)
			return;

		const { result } = event.data;
		if (result !== 'connected' && result !== 'denied' && result !== 'error') return;

		authWindow = null;
		close();
		onResult(result);
	}

	function open(): boolean {
		if (authWindow && !authWindow.closed) {
			authWindow.focus();
			return true;
		}

		close();
		authChannel = new BroadcastChannel(channel);
		authChannel.addEventListener('message', handleMessage);
		authWindow = window.open(path, channel, 'popup,width=685,height=830');

		if (authWindow) return true;
		close();
		return false;
	}

	return { open, close };
}
