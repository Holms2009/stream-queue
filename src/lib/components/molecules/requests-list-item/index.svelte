<script lang="ts">
	import type { TRequest } from '@db/types';
	import { KeyboardSensor, PointerActivationConstraints, PointerSensor } from '@dnd-kit/dom';
	import { createDraggable, createDroppable } from '@dnd-kit/svelte';
	import { Circle, Hourglass, ListEnd, Play, SquareChevronsUp, Trash } from '@lucide/svelte';
	import { untrack } from 'svelte';
	import { fade, fly } from 'svelte/transition';

	import { getRequestStatusLabel } from '../../../utils';

	type Props = {
		class?: string;
		index: number | null;
		data: TRequest;
		dragDisabled?: boolean;
		preview?: boolean;
		onMoveToEnd: () => void;
		onChangeStatus: (status: 'waiting' | 'deferred') => void;
		onActivate?: () => void;
		disabled?: boolean;
		onRemove?: () => void;
	};

	let {
		class: className = '',
		index,
		data,
		dragDisabled = false,
		preview = false,
		onMoveToEnd,
		onChangeStatus,
		onActivate = () => {},
		disabled = false,
		onRemove = () => {}
	}: Props = $props();

	const isPreview = untrack(() => preview);
	const draggable = isPreview
		? null
		: createDraggable({
				get id() {
					return data.id;
				},
				get disabled() {
					return dragDisabled;
				},
				sensors: [
					PointerSensor.configure({
						activationConstraints: [
							new PointerActivationConstraints.Delay({ value: 150, tolerance: 10 })
						]
					}),
					KeyboardSensor
				]
			});
	const droppable = isPreview
		? null
		: createDroppable({
				get id() {
					return data.id;
				}
			});
</script>

<div
	{@attach draggable?.attach}
	{@attach droppable?.attach}
	aria-label={data.title}
	class={[
		'requests-list-item',
		className,
		{ 'requests-list-item_drag-source': draggable?.isDragSource }
	]}
	in:fly={{ y: 10, opacity: 1 }}
	out:fade={{ duration: 200 }}
>
	<div class="requests-list-item__index-wrapper">
		<span class="requests-list-item__index">{index}</span>
	</div>
	<div class="requests-list-item__info">
		<div class="requests-list-item__title-wrapper">
			<span class="requests-list-item__title" title={data.title}>{data.title}</span>
		</div>
		<div class="requests-list-item__text-bottom">
			<span class="requests-list-item__author">{data.viewerName}</span>
			<Circle size={5} />
			<span class={['requests-list-item__status', data.status]}>
				{getRequestStatusLabel(data.status)}
			</span>
		</div>
	</div>

	<div class="requests-list-item__controls">
		<button
			class="requests-list-item__button requests-list-item__button_activate tooltip tooltip_left"
			onclick={onActivate}
			{disabled}
			data-tooltip="Взять"
		>
			<Play size="100%" />
		</button>
		<button
			class="requests-list-item__button tooltip tooltip_left"
			onclick={onMoveToEnd}
			disabled={data.status === 'deferred' || disabled}
			data-tooltip="В конец"
		>
			<ListEnd size="100%" />
		</button>
		<button
			class="requests-list-item__button tooltip tooltip_left"
			onclick={() => onChangeStatus(data.status === 'deferred' ? 'waiting' : 'deferred')}
			{disabled}
			data-tooltip={data.status === 'deferred' ? 'Вернуть в очередь' : 'Отложить'}
		>
			{#if data.status === 'deferred'}
				<SquareChevronsUp size="100%" />
			{:else}
				<Hourglass size="100%" />
			{/if}
		</button>
		<button
			class="requests-list-item__button requests-list-item__button_remove tooltip tooltip_left"
			onclick={onRemove}
			{disabled}
			data-tooltip="Удалить"
		>
			<Trash size="100%" />
		</button>
	</div>
</div>

<style lang="scss">
	@use './requests-list-item.scss';
</style>
