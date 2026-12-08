<script lang="ts">
	import { Button, Checkbox, Modal } from '@atoms';
	import type { MessageLink } from '@utils/inbox';

	type Props = {
		open: boolean;
		links: MessageLink[];
		useVideoTitles: boolean;
		pending: boolean;
		onConfirm: () => void;
		onForm: () => void;
		onClose: () => void;
	};

	let {
		open,
		links,
		useVideoTitles = $bindable(),
		pending,
		onConfirm,
		onForm,
		onClose
	}: Props = $props();

	function handleOpenChange(isOpen: boolean) {
		if (!isOpen && !pending) onClose();
	}
</script>

<Modal
	{open}
	title="Создать заказы?"
	description="В сообщении найдено несколько ссылок. Создать заказы для каждой?"
	onOpenChange={handleOpenChange}
>
	<ul class="message-links-modal__list">
		{#each links as link, index (index)}
			<li class="message-links-modal__list-item" title={link.url}>
				<span class="message-links-modal__link-url">{link.url}</span>
				{#if link.title}
					<span class="message-links-modal__link-title">{link.title}</span>
				{/if}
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
			Добавить заказы
		</Button>
		<Button class="message-links-modal__button" variant="white" onclick={onForm} disabled={pending}>
			Создать вручную
		</Button>
	</div>
</Modal>

<style lang="scss">
	@use './message-links-modal.scss';
</style>
