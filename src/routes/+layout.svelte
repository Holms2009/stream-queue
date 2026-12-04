<script lang="ts">
	import favicon from '@assets/svg/logo.svg';
	import { flip } from 'svelte/animate';
	import { cubicIn, elasticIn, elasticOut } from 'svelte/easing';
	import { fly } from 'svelte/transition';

	import { onNavigate } from '$app/navigation';
	import { asset } from '$app/paths';
	import { page } from '$app/state';

	import '../lib/styles/global.scss';

	import { createNotificationStack, setNotifications } from '../lib/utils/notifications';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	const notifications = createNotificationStack();

	if (typeof window !== 'undefined') setNotifications(notifications);

	onNavigate((navigation) => {
		if (!document.startViewTransition) return;

		return new Promise<void>((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
			});
		});
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Stream Queue</title>
	<meta name="description" content="Управляйте очередью заказов во время стрима." />
	<meta property="og:title" content="Stream Queue" />
	<meta property="og:description" content="Управляйте очередью заказов во время стрима." />
	<meta property="og:image" content={new URL(asset('share.jpg'), page.url.origin).href} />
</svelte:head>

<main class="base-layout">
	<div class="base-layout__content">
		<div class="header"></div>
		{@render children()}
	</div>
</main>

<aside class="notifications" aria-label="Уведомления">
	{#each notifications.items as notification (notification.config.id)}
		<div
			use:notifications.actions.render={notification}
			animate:flip={{ duration: 300 }}
			in:fly={{ x: -10, opacity: 1, easing: elasticOut, duration: 1000 }}
			out:fly={{ x: -10, opacity: 0, easing: cubicIn, duration: 200 }}
		></div>
	{/each}
</aside>

<style lang="scss">
	@use './layout.scss';
</style>
