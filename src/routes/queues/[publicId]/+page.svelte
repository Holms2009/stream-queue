<script lang="ts">
	import { Circle, Clock, Flag, Hourglass } from '@lucide/svelte';
	import { onMount } from 'svelte';
	import { flip } from 'svelte/animate';
	import { fade, fly } from 'svelte/transition';

	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	import { Logo } from '@atoms';
	import type { TRequest } from '@db/types';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let connectionLost = $state(false);

	async function refreshQueue() {
		try {
			await invalidateAll();
		} catch (error) {
			console.error('Не удалось обновить очередь:', error);
		}
	}

	onMount(() => {
		const source = new EventSource(
			resolve('/queues/[publicId]/events', { publicId: page.params.publicId! })
		);

		source.onopen = () => {
			connectionLost = false;
			void refreshQueue();
		};
		source.onerror = () => {
			connectionLost = true;
		};
		source.onmessage = ({ data: message }) => {
			const event: { type?: string } = JSON.parse(message);

			if (event.type === 'queue:updated') void refreshQueue();
		};

		return () => source.close();
	});
</script>

<svelte:head>
	<title>{data.title || 'Очередь'} — Stream Queue</title>
</svelte:head>

<section class="public-queue">
	{#if connectionLost}
		<p class="public-queue__connection-status">Соединение потеряно. Восстанавливаем связь...</p>
	{/if}
	<div class="public-queue__logo">
		<Logo />
	</div>

	<div class="public-queue__header">
		<h1 class="public-queue__title">{data.title || 'Очередь'}</h1>
		{#if data.description}
			<p class="public-queue__description">{data.description}</p>
		{/if}
	</div>

	<section class="public-queue__section">
		<div class="public-queue__section-header">
			<h2 class="public-queue__section-title">Выполняется</h2>
		</div>

		{#if data.activeRequest}
			<div class="public-queue__item public-queue__item_active">
				{@render requestInfo(data.activeRequest)}
			</div>
		{:else}
			<p class="public-queue__empty">Сейчас нет активного заказа</p>
		{/if}
	</section>

	<section class="public-queue__section">
		<div class="public-queue__section-header">
			<h2 class="public-queue__section-title">Очередь</h2>
			<div class="public-queue__counters">
				<div class="tooltip tooltip_left" data-tooltip="Ожидают">
					<Clock size={16} />
				</div>
				<span>{data.counters.waiting}</span>
				<div class="tooltip tooltip_left" data-tooltip="Отложены">
					<Hourglass size={16} />
				</div>
				<span>{data.counters.deferred}</span>
			</div>
		</div>
		{#if data.waitingRequests.length}
			<ol class="public-queue__list">
				{#each data.waitingRequests as request, index (request.id)}
					<li
						class="public-queue__item"
						animate:flip={{ duration: 500 }}
						in:fly={{ y: 10, opacity: 1 }}
						out:fade={{ duration: 200 }}
					>
						<span class="public-queue__index">{index + 1}</span>
						{@render requestInfo(request)}
					</li>
				{/each}
			</ol>
		{:else}
			<p class="public-queue__empty">Нет ожидающих заказов</p>
		{/if}
	</section>

	{#if data.deferredRequests.length}
		<section class="public-queue__section">
			<div class="public-queue__section-header">
				<h2 class="public-queue__section-title">Отложенные</h2>
			</div>
			<ul class="public-queue__list">
				{#each data.deferredRequests as request (request.id)}
					<li class="public-queue__item">{@render requestInfo(request)}</li>
				{/each}
			</ul>
		</section>
	{/if}
</section>

{#snippet requestInfo(request: TRequest)}
	<div class="public-queue__request">
		<span class="public-queue__request-title">{request.title}</span>
		<div class="public-queue__request-details">
			<span class="public-queue__viewer">{request.viewerName}</span>
			{#if request.isUrgent}
				<Circle size={5} />
				<span class="public-queue__urgent"><Flag size={14} /> Срочный</span>
			{/if}
		</div>
	</div>
{/snippet}

<style lang="scss">
	@use './page.scss';
</style>
