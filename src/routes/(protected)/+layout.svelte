<script lang="ts">
	import { onMount } from 'svelte';

	import { connectEvents } from '@utils/events';

	let { children } = $props();

	onMount(() => connectEvents());
</script>

{@render children()}
