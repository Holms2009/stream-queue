<script lang="ts">
	import { Button, Modal } from '@atoms';

	type Props = {
		open?: boolean;
		onSelect: (status: 'completed' | 'deferred') => void;
		onClose?: () => void;
	};

	let { open = $bindable(false), onSelect, onClose }: Props = $props();

	function select(status: 'completed' | 'deferred') {
		open = false;
		onSelect(status);
	}

	function handleOpenChange(isOpen: boolean) {
		if (!isOpen) onClose?.();
	}

	function selectCompleted() {
		select('completed');
	}

	function selectDeferred() {
		select('deferred');
	}

	function close() {
		open = false;
		onClose?.();
	}
</script>

<Modal
	bind:open
	onOpenChange={handleOpenChange}
	title="Есть активный заказ"
	description="Что с ним сделать?"
>
	<div class="request-switch-modal__buttons">
		<Button class="request-switch-modal__button" onclick={selectCompleted}>Завершить</Button>
		<Button class="request-switch-modal__button" onclick={selectDeferred}>Отложить</Button>
		<Button class="request-switch-modal__button" variant="white" onclick={close}>
			Не переключать
		</Button>
	</div>
</Modal>

<style lang="scss">
	@use './request-switch-modal.scss';
</style>
