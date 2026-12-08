<script lang="ts">
	import { Button, Modal } from '@atoms';

	type Props = { open: boolean; onConfirm: () => void; onClose: () => void };

	let { open, onConfirm, onClose }: Props = $props();

	function handleOpenChange(isOpen: boolean) {
		if (!isOpen) onClose();
	}
</script>

<Modal
	{open}
	title="Заменить данные в форме?"
	description="Введённые данные будут заменены данными сообщения."
	onOpenChange={handleOpenChange}
>
	<div class="replace-form-modal__buttons">
		<Button class="replace-form-modal__button" onclick={onConfirm}>Заменить</Button>
		<Button class="replace-form-modal__button" variant="white" onclick={onClose}>Отмена</Button>
	</div>
</Modal>

<style lang="scss">
	@use './replace-form-modal.scss';
</style>
