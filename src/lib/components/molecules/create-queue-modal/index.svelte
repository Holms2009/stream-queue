<script lang="ts">
	import { Button, Modal } from '@atoms';

	type Props = { open?: boolean; hasUnfinishedRequests: boolean; onConfirm: () => void };

	let { open = $bindable(false), hasUnfinishedRequests, onConfirm }: Props = $props();

	function confirm() {
		open = false;
		onConfirm();
	}

	function close() {
		open = false;
	}
</script>

<Modal
	bind:open
	title="Создать новую очередь?"
	description={hasUnfinishedRequests
		? 'В текущей очереди остались незавершённые заказы. Они будут потеряны.'
		: undefined}
>
	<div class="create-queue-modal__buttons">
		<Button class="create-queue-modal__button" onclick={confirm}>Создать</Button>
		<Button class="create-queue-modal__button" variant="white" onclick={close}>Отмена</Button>
	</div>
</Modal>

<style lang="scss">
	@use './create-queue-modal.scss';
</style>
