<script lang="ts">
	import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from '@lucide/svelte';
	import type { StackItemProps } from '@svelte-put/async-stack';
	import { untrack } from 'svelte';

	type Props = StackItemProps<void> & {
		message: string;
		type?: 'info' | 'success' | 'warning' | 'error';
		action?: { label: string; onclick: () => void };
	};

	let { item, message, type = 'info', action }: Props = $props();
	const progressDelay = untrack(() => -((item.progress ?? 0) * item.config.timeout));

	const icons = { info: Info, success: CircleCheck, warning: TriangleAlert, error: CircleAlert };
	let Icon = $derived(icons[type]);

	function close() {
		item.resolve();
	}

	function handleAction() {
		action?.onclick();
		close();
	}
</script>

<div class={['notification', `notification_${type}`]}>
	<Icon class="notification__icon" size="100%" />

	<div class="notification__content">
		<span class="notification__message">{message}</span>

		{#if action}
			<button class="notification__action" type="button" onclick={handleAction}>
				{action.label}
			</button>
		{/if}
	</div>

	<button class="notification__close" type="button" onclick={close}>
		<X size="100%" />
	</button>

	{#if item.config.timeout > 0}
		<div
			class="notification__progress"
			style:animation-duration="{item.config.timeout}ms"
			style:animation-delay="{progressDelay}ms"
			style:animation-play-state={item.state === 'paused' ? 'paused' : 'running'}
		></div>
	{/if}
</div>

<style lang="scss">
	@use './notification.scss';
</style>
