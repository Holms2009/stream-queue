<script lang="ts">
	type Props = { class?: string; size?: 's' | 'm' | 'l' };

	const { class: className = '', size = 's' }: Props = $props();
</script>

<div class={['logo', `logo_${size}`, className]}>
	<span class="logo__text">Stream Queue</span>
</div>

<style lang="scss">
	@use './logo.scss';
</style>
