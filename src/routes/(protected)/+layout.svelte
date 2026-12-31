<script lang="ts">
	import { onMount } from 'svelte';

	import type { TTwitchRedemption } from '@server/services/twitch/types';
	import { connectEvents, subscribeToEvent } from '@utils/events';
	import { notifyInfo } from '@utils/notifications';

	let { children } = $props();

	onMount(() => {
		const unsubscribe = subscribeToEvent('twitch:redemption', (data) => {
			const { user_name, user_input, reward } = data as TTwitchRedemption;
			const message = user_input.trim();

			notifyInfo(
				`${user_name} использовал «${reward.title}» — ${reward.cost} баллов.${message ? ` Сообщение: ${message}` : ''}`
			);
		});
		const disconnect = connectEvents();

		return () => {
			unsubscribe();
			disconnect();
		};
	});
</script>

{@render children()}
