<script lang="ts">
	import favicon from '@assets/svg/logo.svg';

	import { onNavigate } from '$app/navigation';
	import { asset } from '$app/paths';
	import { page } from '$app/state';

	import '../lib/styles/global.scss';

	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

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

<style lang="scss">
	@use './layout.scss';
</style>
