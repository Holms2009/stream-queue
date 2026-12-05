<script lang="ts">
	import { onMount } from 'svelte';
	import { slide } from 'svelte/transition';
	import { z } from 'zod';

	import { enhance, type SubmitFunction } from '$app/forms';
	import { resolve } from '$app/paths';

	import { Button, Input, Logo } from '@atoms';

	import { passwordResetRequestSchema } from '../../lib/utils/auth/validation';
	import { hideLoader, showLoader } from '../../lib/utils/global-app-store/index.svelte';
	import type { AppErrors } from '../../lib/utils/errors';

	let values = $state({ email: '' });
	let fieldErrors = $state<Record<string, string[]>>({});
	let formError = $state('');
	onMount(() => () => hideLoader('forgot-password'));
	let sent = $state(false);

	function clearEmailError() {
		delete fieldErrors.email;
	}

	const formEnhancement: SubmitFunction<
		{ success: true },
		{ status: 'invalid' | 'error'; errors: AppErrors }
	> = ({ cancel }) => {
		const validation = passwordResetRequestSchema.safeParse(values);

		formError = '';
		fieldErrors = {};

		if (!validation.success) {
			fieldErrors = z.flattenError(validation.error).fieldErrors;
			cancel();
			return;
		}

		showLoader('forgot-password');

		return async ({ result }) => {
			if (result.type === 'success') {
				sent = true;
			} else if (result.type === 'failure') {
				formError = result.data?.errors.formErrors[0] ?? '';
				fieldErrors = result.data?.errors.fieldErrors ?? {};
			} else if (result.type === 'error') {
				formError = 'Не удалось отправить запрос. Попробуйте позже.';
			}

			hideLoader('forgot-password');
		};
	};
</script>

<svelte:head>
	<title>Восстановление пароля — Stream Queue</title>
</svelte:head>

<div class="forgot-password">

	<Logo class="forgot-password__logo" size="l" />

	<div class="forgot-password__wrapper">
		<h1 class="forgot-password__title">Восстановление пароля</h1>

		{#if sent}
			<p class="forgot-password__message">
				Если аккаунт с такой почтой существует, мы отправили письмо для сброса пароля.
			</p>
		{:else}
			{#if formError}
				<p class="forgot-password__form-error" transition:slide>{formError}</p>
			{/if}

			<form class="forgot-password__form" method="POST" novalidate use:enhance={formEnhancement}>
				<Input
					class="forgot-password__input"
					name="email"
					type="email"
					placeholder="Email"
					error={fieldErrors.email?.[0]}
					oninput={clearEmailError}
					bind:value={values.email}
				/>
				<Button class="forgot-password__button" type="submit">Отправить письмо</Button>
			</form>
		{/if}
		<a class="forgot-password__link" href={resolve('/login')}>Вернуться ко входу</a>
	</div>

	<div class="forgot-password__light"></div>
</div>

<style lang="scss">
	@use './page.scss';
</style>
