<script lang="ts">
	import { Check, Copy, MessageSquareShare, Tags, Volleyball } from '@lucide/svelte';

	import { Button, IconButton } from '@atoms';
	import type { TRequest } from '@server/db/types';
	import { sendChatMessage } from '@utils/chat/api';
	import type { ChatMessageResult } from '@utils/chat/types';

	import { copyToClipboard } from '../../../utils';
	import { notifyError, notifySuccess, notifyWarning } from '../../../utils/notifications';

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
	let sending = $state(false);

	const DELIVERY_ERRORS = {
		disconnected: 'Аккаунт не подключён',
		revoked: 'Подключите аккаунт заново',
		'rate-limited': 'Превышен лимит отправки сообщений. Попробуйте позже',
		unavailable: 'Не удалось проверить подключение. Попробуйте позже'
	};

	function notifySendResult(result: ChatMessageResult) {
		if (result.status === 'sent') {
			notifySuccess(`Сообщение отправлено в ${result.name}`);
			return;
		}

		if (result.status === 'unknown') {
			notifyWarning(`${result.name}: отправка не подтверждена. Перед повтором проверьте чат`);
			return;
		}

		const reason = 'reason' in result ? result.reason : DELIVERY_ERRORS[result.status];
		notifyError(`${result.name}: ${reason}`);
	}

	async function handleSendToChats() {
		if (sending || disabled) return;
		sending = true;

		try {
			const results = await sendChatMessage(data.title);

			if (!results.length) {
				notifyWarning('Нет подключённых чатов');
				return;
			}

			for (const result of results) notifySendResult(result);
		} catch {
			notifyWarning('Не удалось получить результат отправки. Перед повтором проверьте чаты');
		} finally {
			sending = false;
		}
	}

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
			<IconButton
				class="active-request-card__action"
				tooltip="Название в чаты"
				onclick={handleSendToChats}
				disabled={disabled || sending}
			>
				<MessageSquareShare size="100%" />
			</IconButton>
			<IconButton
				class="active-request-card__action"
				tooltip="Копировать ссылку"
				onclick={handleCopyUrl}
				disabled={!data.url}
			>
				<Tags size="100%" />
			</IconButton>
			<IconButton
				class="active-request-card__action"
				tooltip="Копировать название"
				onclick={handleCopyTitle}
				disabled={data.title === data.url}
			>
				<Copy size="100%" />
			</IconButton>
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
