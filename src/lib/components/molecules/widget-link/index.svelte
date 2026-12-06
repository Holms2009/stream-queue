<script lang="ts">
	import { Copy, RefreshCcwDot, SquareArrowUpExit } from '@lucide/svelte';

	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	import { copyToClipboard } from '@utils';
	import { notifyError, notifySuccess } from '@utils/notifications';
	import { issueWidgetKey } from '@utils/widget/api';
	import type { WidgetType } from '@utils/widget/validation';

	type Props = { class: string; widgetType: WidgetType; token: string | null };

	let { class: className = '', widgetType, token }: Props = $props();

	const widgetRoutes = {
		'request-counter': '/widgets/request-counter/[token]'
	} as const satisfies Record<WidgetType, string>;

	let issuedToken = $state<string | null>(null);
	let currentToken = $derived(issuedToken ?? token);
	let pending = $state(false);
	let url = $derived(
		currentToken
			? new URL(
					resolve(widgetRoutes[widgetType], { token: currentToken }),
					page.url.origin
				).href
			: ''
	);

	async function handleIssue() {
		pending = true;

		try {
			issuedToken = await issueWidgetKey(widgetType);
			notifySuccess('Ссылка обновлена');
		} catch (error) {
			console.error('Не удалось создать ссылку виджета:', error);
			notifyError('Не удалось создать ссылку виджета');
		} finally {
			pending = false;
		}
	}

	async function handleCopy() {
		try {
			await copyToClipboard(url);
			notifySuccess('Ссылка скопирована');
		} catch (error) {
			console.error('Не удалось скопировать ссылку виджета:', error);
			notifyError('Не удалось скопировать ссылку');
		}
	}
</script>

<div class={['widget-link', className]}>
	<span class="widget-link__url">{url || 'Ссылка не выпущена'}</span>

	{#if currentToken}
		<button
			class="widget-link__button tooltip tooltip_top"
			onclick={handleCopy}
			data-tooltip="Скопировать ссылку"
		>
			<Copy size="100%" />
		</button>
	{/if}

	<button
		class="widget-link__button tooltip tooltip_top"
		onclick={handleIssue}
		disabled={pending}
		data-tooltip={currentToken ? 'Перевыпустить ссылку' : 'Создать ссылку'}
	>
		{#if currentToken}
			<RefreshCcwDot size="100%" />
		{:else}
			<SquareArrowUpExit size="100%" />
		{/if}
	</button>
</div>

<style lang="scss">
	@use './widget-link.scss';
</style>
