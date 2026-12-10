<script lang="ts">
	import daIcon from '@assets/svg/donationalerts.svg';
	import { ListPlus, Trash } from '@lucide/svelte';
	import { cubicIn, elasticOut } from 'svelte/easing';
	import { fly } from 'svelte/transition';

	import { IconButton } from '@atoms';
	import { getMessageParts, type MessageLink, type TInboxMessage } from '@utils/inbox';
	import { getVideoTitle } from '@utils/inbox/api';
	import { getYouTubeVideoId } from '@utils/youtube';

	type Props = {
		data: TInboxMessage;
		onCreate: (links: MessageLink[]) => void;
		onDelete: () => void;
	};

	let { data, onCreate, onDelete }: Props = $props();
	let messageElement = $state<HTMLParagraphElement>();
	let messageHeight = $state(0);
	let isTruncated = $state(false);
	let parts = $derived(getMessageParts(data.message));
	let links = $state<MessageLink[]>([]);
	let loadingTitles = $state(false);

	$effect(() => {
		const messageLinks = parts
			.filter((part) => part.type === 'link')
			.map((part) => ({ url: part.value, title: null }));
		const controller = new AbortController();
		const hasVideos = messageLinks.some((link) => getYouTubeVideoId(link.url) !== null);

		links = messageLinks;
		loadingTitles = hasVideos;

		if (hasVideos) void loadTitles(messageLinks, controller.signal);

		return () => controller.abort();
	});

	async function loadTitles(messageLinks: MessageLink[], signal: AbortSignal) {
		const resolved = await Promise.all(
			messageLinks.map(async (link) => {
				const videoId = getYouTubeVideoId(link.url);

				return { ...link, title: videoId ? await getVideoTitle(videoId, signal) : null };
			})
		);

		if (signal.aborted) return;

		links = resolved;
		loadingTitles = false;
	}

	$effect(() => {
		if (!messageElement || !data.message) return;

		const element = messageElement;
		const observer = new ResizeObserver(() => {
			messageHeight = element.scrollHeight;
			isTruncated = messageHeight > parseFloat(getComputedStyle(element).lineHeight) * 3;
		});

		observer.observe(element);

		return () => observer.disconnect();
	});

	function formatDonationDate(createdAt: string): string {
		const [date, time] = createdAt.split(' ');
		const [year, month, day] = date.split('-');

		return `${day}.${month}.${year} ${time.slice(0, 5)}`;
	}
</script>

<div
	class={['inbox-card', { 'inbox-card_new': data.isNew }]}
	style:--message-height="{messageHeight}px"
	in:fly={{ x: -10, opacity: 1, easing: elasticOut, duration: 1000 }}
	out:fly={{ x: -10, opacity: 0, easing: cubicIn, duration: 200 }}
>
	<div class="inbox-card__header">
		<span class="inbox-card__time">{formatDonationDate(data.time)}</span>
		<div class="inbox-card__actions">
			<IconButton
				class="inbox-card__action inbox-card__action_create"
				onclick={() => onCreate(links)}
				disabled={loadingTitles}
				tooltip="Создать заказ"
				tooltipPosition="bottom"
			>
				<ListPlus size="100%" />
			</IconButton>
			<IconButton
				class="inbox-card__action inbox-card__action_delete"
				onclick={onDelete}
				tooltip="Удалить"
				tooltipPosition="bottom"
			>
				<Trash size="100%" />
			</IconButton>
		</div>
	</div>
	{#if data.message}
		<div class="inbox-card__message-wrap" class:inbox-card__message-wrap_truncated={isTruncated}>
			<p class="inbox-card__message" bind:this={messageElement}>
				{#each parts as part, index (index)}
					{#if part.type === 'link'}
						<a
							class="inbox-card__link"
							href={part.value}
							target="_blank"
							rel="noopener noreferrer external"
						>
							{part.value}
						</a>
					{:else}{part.value}{/if}
				{/each}
			</p>
		</div>
	{/if}
	<div class="inbox-card__footer">
		<span class="inbox-card__user-name">{data.username}</span>
		{#if data.donation}
			<span class="inbox-card__amount">{data.donation.amount} {data.donation.currency}</span>
		{/if}
	</div>

	<img class="inbox-card__provider-icon" src={daIcon} alt="" />
</div>

<style lang="scss">
	@use './inbox-card.scss';
</style>
