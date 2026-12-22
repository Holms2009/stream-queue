<script lang="ts">
	import { Loader2 } from '@lucide/svelte';
	import type { HTMLTextareaAttributes } from 'svelte/elements';
	import { slide } from 'svelte/transition';

	type Props = Omit<HTMLTextareaAttributes, 'value'> & {
		value?: string;
		error?: string;
		loading?: boolean;
	};

	let {
		value = $bindable(''),
		class: className,
		loading = false,
		error,
		...rest
	}: Props = $props();
</script>

<div class={['textarea', className, error ? 'textarea_error' : '']}>
	<textarea class="textarea__field" bind:value {...rest}></textarea>
	{#if error}
		<p class="textarea__error" transition:slide>{error}</p>
	{/if}
	{#if loading}
		<div class="textarea__loader">
			<Loader2 size="100%" />
		</div>
	{/if}
</div>

<style lang="scss">
	@use './textarea.scss';
</style>
