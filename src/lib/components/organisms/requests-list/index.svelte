<script lang="ts">
	import { RestrictToVerticalAxis } from '@dnd-kit/abstract/modifiers';
	import { DragDropProvider, DragOverlay } from '@dnd-kit/svelte';
	import type { ComponentProps } from 'svelte';
	import { flip } from 'svelte/animate';

	import { RequestsListItem } from '@molecules';

	import {
		moveRequest,
		sameRequestGroup,
		type DragRequest,
		type QueueGroup
	} from '../../../utils/request';

	type Props = {
		class?: string;
		requests: DragRequest[];
		disabled: boolean;
		dragDisabled: boolean;
		onMove: (requestId: number, position?: number) => void;
		onRemove: (requestId: number) => void;
		onChangeStatus: (requestId: number, status: QueueGroup | 'active') => void;
		onChangeUrgency: (requestId: number, isUrgent: boolean) => void;
	};

	let {
		class: className = '',
		requests,
		disabled,
		dragDisabled,
		onMove,
		onRemove,
		onChangeStatus,
		onChangeUrgency
	}: Props = $props();

	let dragPreview = $state.raw<{ requests: DragRequest[]; items: DragRequest[] } | null>(null);
	let items = $derived(dragPreview?.requests === requests ? dragPreview.items : requests);

	const handleDragOver: NonNullable<ComponentProps<typeof DragDropProvider>['onDragOver']> = (
		event
	) => {
		const { source, target } = event.operation;
		const dragged = items.find((item) => item.id === source?.id);
		const hovered = items.find((item) => item.id === target?.id);

		if (!dragged || !hovered || !sameRequestGroup(dragged, hovered) || dragged.id === hovered.id) {
			return;
		}

		const position =
			items
				.filter((item) => sameRequestGroup(item, dragged))
				.findIndex((item) => item.id === hovered.id) + 1;

		dragPreview = { requests, items: moveRequest(items, dragged.id, position) };
	};

	const handleDragEnd: NonNullable<ComponentProps<typeof DragDropProvider>['onDragEnd']> = (
		event
	) => {
		const dragged = requests.find((item) => item.id === event.operation.source?.id);

		if (!event.canceled && dragged) {
			const position =
				items
					.filter((item) => sameRequestGroup(item, dragged))
					.findIndex((item) => item.id === dragged.id) + 1;

			const previousPosition =
				requests
					.filter((item) => sameRequestGroup(item, dragged))
					.findIndex((item) => item.id === dragged.id) + 1;

			if (position && position !== previousPosition) onMove(dragged.id, position);
		}

		dragPreview = null;
	};
</script>

<DragDropProvider
	modifiers={[RestrictToVerticalAxis]}
	onDragOver={handleDragOver}
	onDragEnd={handleDragEnd}
>
	<div class={['requests-list', className]} aria-label="Очередь заказов">
		{#each items as request, index (request.id)}
			<div animate:flip={{ duration: 300 }}>
				<RequestsListItem
					data={request}
					index={request.status === 'waiting' ? index + 1 : null}
					onRemove={() => onRemove(request.id)}
					{disabled}
					{dragDisabled}
					{onMove}
					{onChangeStatus}
					{onChangeUrgency}
				/>
			</div>
		{/each}
	</div>
	<DragOverlay dropAnimation={null}>
		{#snippet children(source)}
			{@const dragged = items.find((item) => item.id === source.id)}

			{#if dragged}
				<div class="requests-list__drag-overlay">
					<RequestsListItem
						data={dragged}
						preview={true}
						index={items
							.filter((item) => item.status === dragged.status)
							.findIndex((item) => item.id === dragged.id) + 1}
						disabled={true}
					/>
				</div>
			{/if}
		{/snippet}
	</DragOverlay>
</DragDropProvider>

<style lang="scss">
	@use './requests-list.scss';
</style>
