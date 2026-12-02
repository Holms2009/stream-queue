<script lang="ts">
	import { CircleCheck, CircleX } from '@lucide/svelte';

	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';

	import { Button } from '@atoms';

	import { resendEmailVerification } from '../../../lib/utils/auth/api';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let sendingEmail = $state(false);
	let emailMessage = $state('');

	async function handleSendVerification() {
		if (sendingEmail) return;

		sendingEmail = true;
		emailMessage = '';

		try {
			const { status } = await resendEmailVerification();

			if (status === 'already_verified') {
				await refreshAll();
				return;
			}

			emailMessage = 'Письмо отправлено';
		} catch (error) {
			console.error('Не удалось отправить письмо подтверждения:', error);
			emailMessage = 'Не удалось отправить письмо. Попробуйте ещё раз.';
		} finally {
			sendingEmail = false;
		}
	}
</script>

<svelte:head>
	<title>Настройки — Stream Queue</title>
</svelte:head>

<section class="settings">
	<h1>Настройки</h1>
	<div class="settings__section">
		<div class="settings__row">
			<span class="settings__label">Электронная почта</span>
			<div class="settings__email">
				<span class="settings__value">{data.email}</span>
				<div
					class={[
						'settings__verification-mark tooltip tooltip_top',
						data.emailVerified
							? 'settings__verification-mark_green'
							: 'settings__verification-mark_red'
					]}
					data-tooltip={data.emailVerified ? 'Почта подтверждена' : 'Почта не подтверждена'}
				>
					{#if data.emailVerified}
						<CircleCheck size="100%" />
					{:else}
						<CircleX size="100%" />
					{/if}
				</div>
			</div>
		</div>
		{#if !data.emailVerified}
			<Button
				class="settings__verification-button"
				disabled={sendingEmail}
				onclick={handleSendVerification}
			>
				Подтвердить почту
			</Button>
			{#if emailMessage}
				<p class="settings__verification-message">{emailMessage}</p>
			{/if}
		{/if}
	</div>
	<a class="settings__back" href={resolve('/(protected)')}>Назад</a>
</section>

<style lang="scss">
	@use './page.scss';
</style>
