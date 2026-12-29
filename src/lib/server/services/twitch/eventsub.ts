import { EventSubWebSocket } from '@shevernitskiy/twitch-eventsub';

import type { TTwitchEventSubHandlers, TTwitchEventSubReady } from './types';
import { twitchRedemptionSchema, twitchRevocationSchema } from './validation';

export function startTwitchEventSub({
	signal,
	subscribe,
	onRedemption,
	onRevocation,
	onError
}: TTwitchEventSubHandlers) {
	const client = new EventSubWebSocket();
	const ready = Promise.withResolvers<TTwitchEventSubReady>();
	let stopped = false;
	let started = false;
	let subscribedSession = '';

	function stop() {
		if (stopped) return;
		stopped = true;
		signal.removeEventListener('abort', stop);
		client.stop();
		ready.resolve(null);
	}

	function fail(error: unknown) {
		if (stopped) return;
		if (!started) ready.reject(error);
		stop();
		if (started) onError(error);
	}

	client.onEvent('new-session', (sessionId) => {
		if (stopped || sessionId === subscribedSession) return;
		void subscribe(sessionId)
			.then(() => {
				if (stopped || client.sessionId !== sessionId) return;
				subscribedSession = sessionId;
				started = true;
				ready.resolve(stop);
			})
			.catch((error: unknown) => {
				if (client.sessionId === sessionId) fail(error);
			});
	});

	client.onEvent('channel.channel_points_custom_reward_redemption.add', (event) => {
		if (stopped) return;
		const parsed = twitchRedemptionSchema.safeParse(event);
		if (parsed.success) void onRedemption(parsed.data).catch(fail);
	});

	client.onEvent('revocation', (message) => {
		if (stopped) return;
		const parsed = twitchRevocationSchema.safeParse(message);
		if (!parsed.success) return;
		void onRevocation(parsed.data.payload.subscription)
			.then((applies) => {
				if (applies) fail(new Error('Подписка EventSub отозвана Twitch'));
			})
			.catch(fail);
	});

	client.onError((error) => {
		if (error.fatal) fail(error);
	});

	signal.addEventListener('abort', stop, { once: true });

	if (signal.aborted) {
		stop();
	} else {
		try {
			client.start();
		} catch (error) {
			fail(error);
		}
	}

	return ready.promise;
}
