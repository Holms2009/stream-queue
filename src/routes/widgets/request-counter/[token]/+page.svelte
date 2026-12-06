<script lang="ts">
	import { onMount } from 'svelte';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let updatedCounters = $state<typeof data.counters | null>(null);
	let counters = $derived(updatedCounters ?? data.counters);
	let valid = $state(true);

	onMount(() => {
		const timer = setInterval(async () => {
			try {
				const response = await fetch(`/api/widgets/request-counter/${data.token}`);

				if (!response.ok) {
					if (response.status === 404) {
						valid = false;
						clearInterval(timer);
					}

					return;
				}

				const result: { counters: typeof data.counters } = await response.json();

				updatedCounters = result.counters;
			} catch (error) {
				console.error('Не удалось обновить счётчик заказов:', error);
			}
		}, 5000);
		return () => clearInterval(timer);
	});
</script>

{#if valid}
	<div class="request-counter">
		<h1 class="request-counter__title">Заказы</h1>
		<span class="request-counter__line">Срочные: {counters.urgent}</span>
		<span class="request-counter__line">Обычные: {counters.common}</span>
	</div>
{/if}

<style lang="scss">
	@use './page.scss';
</style>
