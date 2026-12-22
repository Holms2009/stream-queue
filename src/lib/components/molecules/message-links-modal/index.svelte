<script lang="ts">
	import { Flag } from '@lucide/svelte';

	import { Button, Checkbox, Modal } from '@atoms';
	import type { MessageRequestLink } from '@utils/inbox';

	type Props = {
		open: boolean;
		links: MessageRequestLink[];
		useVideoTitles: boolean;
		pending: boolean;
		onConfirm: () => void;
		onForm: () => void;
		onClose: () => void;
	};

	let {
		open,
		links = $bindable(),
		useVideoTitles = $bindable(),
		pending,
		onConfirm,
		onForm,
		onClose
	}: Props = $props();

	function handleOpenChange(isOpen: boolean) {
		if (!isOpen && !pending) onClose();
	}

	function toggleUrgency(index: number) {
		links[index].isUrgent = !links[index].isUrgent;
	}
</script>

<Modal
	{open}
	title={links.length === 1 ? 'Создать заказ?' : 'Создать заказы?'}
	description={links.length === 1
		? 'В сообщении найдена ссылка. Создать заказ?'
		: 'В сообщении найдено несколько ссылок. Создать заказы для каждой?'}
	onOpenChange={handleOpenChange}
>
	<ul class="message-links-modal__list">
		{#each links as link, index (index)}
			<li
				class={[
					'message-links-modal__list-item',
					{ 'message-links-modal__list-item_urgent': link.isUrgent }
				]}
				title={link.url}
			>
				<div class="message-links-modal__item-wrapper">
					<span class="message-links-modal__link-url">{link.url}</span>
					{#if link.title}
						<span class="message-links-modal__link-title">{link.title}</span>
					{/if}
				</div>
				<button
					class="message-links-modal__urgent-toggle tooltip tooltip_top"
					type="button"
					onclick={() => toggleUrgency(index)}
					disabled={pending}
					data-tooltip={link.isUrgent ? 'Выкл. срочность' : 'Вкл. срочность'}
				>
					<Flag size="100%" />
				</button>
			</li>
		{/each}
	</ul>
	<Checkbox
		class="message-links-modal__checkbox"
		bind:checked={useVideoTitles}
		label="Использовать распознанные названия"
	/>
	<div class="message-links-modal__buttons">
		<Button class="message-links-modal__button" onclick={onConfirm} disabled={pending}>
			{links.length === 1 ? 'Добавить заказ' : 'Добавить заказы'}
		</Button>
		<Button class="message-links-modal__button" variant="white" onclick={onForm} disabled={pending}>
			Создать вручную
		</Button>
	</div>
</Modal>

<style lang="scss">
	@use './message-links-modal.scss';
</style>
