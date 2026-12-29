<script lang="ts">
	import daLogo from '@assets/svg/donationalerts.svg';
	import twitchLogo from '@assets/svg/twitch.svg';
	import { CircleCheck, CircleX } from '@lucide/svelte';
	import { untrack } from 'svelte';
	import { z } from 'zod';

	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';

	import { Button, Input } from '@atoms';
	import { TwitchRewards, WidgetLink } from '@molecules';
	import { DonationAlertsConnection, TwitchConnection } from '@organisms';
	import { changePassword, resendEmailVerification } from '@utils/auth/api';
	import { changePasswordSchema } from '@utils/auth/validation';
	import { notifyError } from '@utils/notifications';
	import { saveTwitchRewards } from '@utils/twitch/api';
	import type {
		TwitchConnection as TwitchConnectionData,
		TwitchRewardsData
	} from '@utils/twitch/types';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let sendingEmail = $state(false);
	let emailMessage = $state('');
	let passwordValues = $state({ currentPassword: '', password: '', confirmPassword: '' });
	let passwordErrors = $state<Partial<Record<keyof typeof passwordValues, string[]>>>({});
	let passwordMessage = $state('');
	let passwordPending = $state(false);

	let twitchConnection = $state<TwitchConnectionData | null>(untrack(() => data.twitchConnection));
	let twitchRewards = $state<TwitchRewardsData | null>(null);
	let trackedRewardIds = $state<string[]>([]);
	let rewardsPending = $state(false);

	$effect(() => {
		if (twitchConnection?.status !== 'connected') {
			twitchRewards = null;
			return;
		}

		twitchRewards = {
			rewards: twitchConnection.rewards,
			trackedRewardIds: twitchConnection.trackedRewardIds
		};

		const availableIds = new Set(twitchConnection.rewards.map(({ id }) => id));

		trackedRewardIds = twitchConnection.trackedRewardIds.filter((id) => availableIds.has(id));
	});

	async function selectReward(id: string) {
		if (rewardsPending) return;

		const previousIds = trackedRewardIds;
		const connection = twitchConnection;

		trackedRewardIds = previousIds.includes(id)
			? previousIds.filter((selectedId) => selectedId !== id)
			: [...previousIds, id];

		rewardsPending = true;

		try {
			const result = await saveTwitchRewards(trackedRewardIds);

			if (connection !== twitchConnection) return;

			twitchRewards = result;
			trackedRewardIds = result.trackedRewardIds;
		} catch {
			if (connection !== twitchConnection) return;

			trackedRewardIds = previousIds;
			notifyError('Не удалось сохранить выбор наград');
		} finally {
			rewardsPending = false;
		}
	}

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

	function clearPasswordError(event: Event & { currentTarget: HTMLInputElement }) {
		const name = event.currentTarget.name as keyof typeof passwordValues;

		delete passwordErrors[name];

		if (name === 'password') delete passwordErrors.confirmPassword;

		passwordMessage = '';
	}

	async function handleChangePassword(event: SubmitEvent) {
		event.preventDefault();
		if (passwordPending) return;

		passwordErrors = {};
		passwordMessage = '';

		const parsed = changePasswordSchema.safeParse(passwordValues);

		if (!parsed.success) {
			passwordErrors = z.flattenError(parsed.error).fieldErrors;
			return;
		}

		passwordPending = true;

		try {
			const result = await changePassword(parsed.data);

			if (!result.success) {
				passwordErrors = result.errors;
				passwordMessage = result.message ?? '';
				return;
			}

			passwordValues = { currentPassword: '', password: '', confirmPassword: '' };
			passwordMessage = 'Пароль изменён';
		} catch (error) {
			console.error('Не удалось изменить пароль:', error);
			passwordMessage = 'Не удалось изменить пароль. Попробуйте ещё раз.';
		} finally {
			passwordPending = false;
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
			<div class="settings__label-wrapper">
				<span class="settings__label">Электронная почта</span>
			</div>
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

			{#if !data.emailVerified}
				<Button
					class="settings__verification-button"
					disabled={sendingEmail}
					onclick={handleSendVerification}
				>
					Подтвердить почту
				</Button>
				{#if emailMessage}
					<p class="settings__message">{emailMessage}</p>
				{/if}
			{/if}
		</div>

		<div class="settings__row">
			<div class="settings__label-wrapper">
				<span class="settings__label">Смена пароля</span>
			</div>
			<form class="settings__password-form" onsubmit={handleChangePassword} novalidate>
				<Input
					class="settings__password-input"
					name="currentPassword"
					type="password"
					placeholder="Текущий пароль"
					error={passwordErrors.currentPassword?.[0]}
					oninput={clearPasswordError}
					bind:value={passwordValues.currentPassword}
				/>
				<Input
					class="settings__password-input"
					name="password"
					type="password"
					placeholder="Новый пароль"
					error={passwordErrors.password?.[0]}
					oninput={clearPasswordError}
					bind:value={passwordValues.password}
				/>
				<Input
					class="settings__password-input"
					name="confirmPassword"
					type="password"
					placeholder="Повторите пароль"
					error={passwordErrors.confirmPassword?.[0]}
					oninput={clearPasswordError}
					bind:value={passwordValues.confirmPassword}
				/>
				<Button class="settings__change-password-button" type="submit" disabled={passwordPending}>
					Изменить пароль
				</Button>
				{#if passwordMessage}<p class="settings__message">{passwordMessage}</p>{/if}
			</form>
		</div>

		<div class="settings__row">
			<div class="settings__label-wrapper">
				<span class="settings__label">Счётчик заказов для OBS</span>
			</div>
			<WidgetLink
				class="settings__widget-link"
				widgetType="request-counter"
				token={data.widgetTokens['request-counter']}
			/>
		</div>

		<div class="settings__row">
			<div class="settings__label-wrapper">
				<img class="settings__label-icon" src={daLogo} alt="" />
				<span class="settings__label">DonationAlerts</span>
			</div>
			<DonationAlertsConnection />
		</div>

		<div class="settings__row">
			<div class="settings__label-wrapper">
				<img class="settings__label-icon" src={twitchLogo} alt="" />
				<span class="settings__label">Twitch</span>
			</div>

			<TwitchConnection bind:connection={twitchConnection} />

			{#if twitchRewards && twitchConnection?.status === 'connected'}
				<TwitchRewards
					rewards={twitchRewards.rewards}
					pending={rewardsPending}
					onSelect={selectReward}
					{trackedRewardIds}
				/>
			{/if}
		</div>
	</div>
	<a class="settings__back" href={resolve('/(protected)')}>Назад</a>
</section>

<style lang="scss">
	@use './page.scss';
</style>
