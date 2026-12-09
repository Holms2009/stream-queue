<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';

	type Props = HTMLButtonAttributes & {
		tooltip?: string;
		tooltipPosition?: 'top' | 'right' | 'bottom' | 'left';
	};

	let {
		children,
		type = 'button',
		tooltip,
		tooltipPosition = 'top',
		class: className,
		...rest
	}: Props = $props();
</script>

<button
	class={['icon-button', tooltip && `tooltip tooltip_${tooltipPosition}`, className]}
	{type}
	data-tooltip={tooltip}
	{...rest}
>
	{@render children?.()}
</button>

<style lang="scss">
	@use './icon-button.scss';
</style>
