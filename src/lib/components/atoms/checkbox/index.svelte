<script lang="ts">
	import { Check } from '@lucide/svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { scale } from 'svelte/transition';

	type Props = Omit<HTMLInputAttributes, 'type' | 'checked'> & { checked?: boolean; label: string };

	let { checked = $bindable(false), label, class: className, ...rest }: Props = $props();
</script>

<label class={['checkbox', className]}>
	<input class="checkbox__input" type="checkbox" bind:checked {...rest} />
	<div class="checkbox__display">
		{#if checked}
			<div
				class="checkbox__mark-wrapper"
				transition:scale={{ duration: 200, start: 0.5, opacity: 0.5 }}
			>
				<Check size="100%" />
			</div>
		{/if}
	</div>
	<span class="checkbox__label">{label}</span>
</label>

<style lang="scss">
	@use './checkbox.scss';
</style>
