<script lang="ts">
	import { Link, Repeat, Unplug } from '@lucide/svelte';
	import { onMount } from 'svelte';

	import { IconButton } from '@atoms';
	import { notifyError, notifySuccess, notifyWarning } from '@utils/notifications';
	import { disconnectTwitch, getTwitchConnection, type TwitchConnection } from '@utils/twitch/api';
	import { createTwitchAuthorization } from '@utils/twitch/authorization';

	let connection = $state<TwitchConnection | null>(null);
	let pending = $state(false);
	let unavailable = $state(false);
	const authorization = createTwitchAuthorization(handleAuthorizationResult);

	async function loadConnection() {
		pending = true;
		unavailable = false;

		try {
			connection = await getTwitchConnection();
		} catch {
			unavailable = true;
		} finally {
			pending = false;
		}
	}

	function handleConnect() {
		if (!authorization.open()) notifyError('Не удалось открыть окно подключения Twitch');
	}

	async function handleDisconnect() {
		pending = true;

		try {
			await disconnectTwitch();

			connection = { status: 'disconnected' };
			unavailable = false;

			notifySuccess('Twitch отключён');
		} catch {
			notifyError('Не удалось отключить Twitch');
		} finally {
			pending = false;
		}
	}

	function handleAuthorizationResult(result: 'connected' | 'denied' | 'error') {
		if (result === 'connected') {
			notifySuccess('Twitch подключён');
			void loadConnection();
		} else if (result === 'denied') {
			notifyWarning('Подключение Twitch отменено');
		} else if (result === 'error') {
			notifyError('Не удалось подключить Twitch');
		}
	}

	function initialize() {
		void loadConnection();

		return authorization.close;
	}

	onMount(initialize);
</script>

<div class="twitch-connection">
	{#if unavailable}
		<div class="twitch-connection__row">
			<span class="twitch-connection__message"> Не удалось получить состояние подключения </span>
			<IconButton
				class="twitch-connection__button"
				onclick={loadConnection}
				disabled={pending}
				tooltip="Повторить"
			>
				<Repeat size="100%" />
			</IconButton>
			<IconButton
				class="twitch-connection__button"
				onclick={handleDisconnect}
				disabled={pending}
				tooltip="Отключить аккаунт"
			>
				<Unplug size="100%" />
			</IconButton>
		</div>
	{:else if connection?.status === 'connected'}
		<div class="twitch-connection__row">
			<span class="twitch-connection__message">
				Подключен <span class="twitch-connection__acc-name">{connection.name}</span>
			</span>
			<IconButton
				class="twitch-connection__button"
				onclick={handleDisconnect}
				disabled={pending}
				tooltip="Отключить аккаунт"
			>
				<Unplug size="100%" />
			</IconButton>
		</div>
	{:else if connection?.status === 'revoked'}
		<div class="twitch-connection__row">
			<span class="twitch-connection__message">
				Доступ к аккаунту <span class="twitch-connection__acc-name">{connection.name}</span> нарушен
			</span>
			<IconButton
				class="twitch-connection__button"
				onclick={handleConnect}
				disabled={pending}
				tooltip="Подключить заново"
			>
				<Repeat size="100%" />
			</IconButton>
			<IconButton
				class="twitch-connection__button"
				onclick={handleDisconnect}
				disabled={pending}
				tooltip="Отключить аккаунт"
			>
				<Unplug size="100%" />
			</IconButton>
		</div>
	{:else if connection?.status === 'disconnected'}
		<div class="twitch-connection__row">
			<span class="twitch-connection__message">Аккаунт не подключен</span>
			<IconButton
				class="twitch-connection__button"
				onclick={handleConnect}
				disabled={pending}
				tooltip="Подключить аккаунт"
			>
				<Link size="100%" />
			</IconButton>
		</div>
	{:else}
		<span class="twitch-connection__message">Проверяем подключение…</span>
	{/if}
</div>

<style lang="scss">
	@use './twitch-connection.scss';
</style>
