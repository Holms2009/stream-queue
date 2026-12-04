<script lang="ts">
	import { Check, Copy, Tags, Volleyball } from '@lucide/svelte';

	import { Button } from '@atoms';
	import type { TRequest } from '@server/db/types';

	import { copyToClipboard } from '../../../utils';
	import { notifyError, notifySuccess } from '../../../utils/notifications';

	type Props = {
		data: TRequest;
		class?: string;
		canTakeNext: boolean;
		disabled?: boolean;
		onNext: () => void;
		onDefer: () => void;
		onComplete: () => void;
	};

	let {
		data,
		class: className = '',
		canTakeNext,
		disabled = false,
		onNext,
		onDefer,
		onComplete
	}: Props = $props();

	async function copyValue(value: string) {
		try {
			await copyToClipboard(value);

			notifySuccess('Скопировано');
		} catch (error) {
			console.error('Не удалось скопировать данные:', error);

			notifyError('Не удалось скопировать');
		}
	}

	function handleCopyUrl() {
		if (data.url) void copyValue(data.url);
	}

	function handleCopyTitle() {
		void copyValue(data.title);
	}
</script>

<div class={['active-request-card', className]}>
	<div class="active-request-card__header">
		<Volleyball class="active-request-card__icon" size={20} />
		<h6 class="active-request-card__label">Сейчас выполняется</h6>
		<div class="active-request-card__actions">
			<button
				class="active-request-card__action tooltip tooltip_bottom"
				data-tooltip="Копировать ссылку"
				onclick={handleCopyUrl}
				disabled={!data.url}
			>
				<Tags size="100%" />
			</button>
			<button
				class="active-request-card__action tooltip tooltip_bottom"
				data-tooltip="Копировать название"
				onclick={handleCopyTitle}
				disabled={data.title === data.url}
			>
				<Copy size="100%" />
			</button>
		</div>
	</div>
	{#if data.url}
		<a
			class="active-request-card__title"
			href={data.url}
			target="_blank"
			title={data.title}
			rel="external noopener noreferrer"
		>
			{data.title}
		</a>
	{:else}
		<h4 class="active-request-card__title" title={data.title}>{data.title}</h4>
	{/if}
	<span class="active-request-card__author">Заказал: {data.viewerName}</span>
	<div class="active-request-card__buttons">
		<Button class="active-request-card__button" variant="white" {disabled} onclick={onNext}>
			<Check class="active-request-card__checkmark" size={18} />{canTakeNext
				? 'Готово, следующий'
				: 'Готово'}
		</Button>
		<Button class="active-request-card__button" withBorder {disabled} onclick={onDefer}>
			Отложить
		</Button>
		{#if canTakeNext}
			<Button class="active-request-card__button" withBorder {disabled} onclick={onComplete}>
				Завершить
			</Button>
		{/if}
	</div>
</div>

<style lang="scss">
	@use './active-request-card.scss';
</style>
