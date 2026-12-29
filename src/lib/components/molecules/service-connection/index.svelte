<script lang="ts">
	import { Link, Repeat, Unplug } from '@lucide/svelte';
	import { onMount } from 'svelte';

	import { IconButton } from '@atoms';
	import { notifyError, notifySuccess, notifyWarning } from '@utils/notifications';
	import type {
		AuthorizationResult,
		ServiceAuthorization,
		ServiceConnection
	} from '@utils/service-connection/types';

	type Props = {
		name: string;
		color: string;
		getConnection: () => Promise<ServiceConnection>;
		disconnect: () => Promise<void>;
		createAuthorization: (onResult: (result: AuthorizationResult) => void) => ServiceAuthorization;
		initialConnection?: ServiceConnection | null;
	};

	let {
		name,
		color,
		getConnection,
		disconnect,
		createAuthorization,
		initialConnection = null
	}: Props = $props();

	let connection = $state<ServiceConnection | null>(null);
	let pending = $state(false);
	let unavailable = $state(false);
	let authorization: ServiceAuthorization;

	async function loadConnection() {
		pending = true;
		unavailable = false;

		try {
			connection = await getConnection();
		} catch {
			unavailable = true;
		} finally {
			pending = false;
		}
	}

	function handleConnect() {
		if (!authorization.open()) notifyError(`Не удалось открыть окно подключения ${name}`);
	}

	async function handleDisconnect() {
		pending = true;

		try {
			await disconnect();

			connection = { status: 'disconnected' };
			unavailable = false;

			notifySuccess(`${name} отключён`);
		} catch {
			notifyError(`Не удалось отключить ${name}`);
		} finally {
			pending = false;
		}
	}

	function handleAuthorizationResult(result: AuthorizationResult) {
		if (result === 'connected') {
			notifySuccess(`${name} подключён`);
			void loadConnection();
		} else if (result === 'denied') {
			notifyWarning(`Подключение ${name} отменено`);
		} else if (result === 'error') {
			notifyError(`Не удалось подключить ${name}`);
		}
	}

	function initialize() {
		authorization = createAuthorization(handleAuthorizationResult);
		if (initialConnection) connection = initialConnection;
		else void loadConnection();

		return authorization.close;
	}

	onMount(initialize);
</script>

<div class="service-connection" style:--service-color={color}>
	{#if unavailable}
		<div class="service-connection__row">
			<span class="service-connection__message"> Не удалось получить состояние подключения </span>
			<IconButton
				class="service-connection__button"
				onclick={loadConnection}
				disabled={pending}
				tooltip="Повторить"
			>
				<Repeat size="100%" />
			</IconButton>
			<IconButton
				class="service-connection__button"
				onclick={handleDisconnect}
				disabled={pending}
				tooltip="Отключить аккаунт"
			>
				<Unplug size="100%" />
			</IconButton>
		</div>
	{:else if connection?.status === 'connected'}
		<div class="service-connection__row">
			<span class="service-connection__message">
				Подключен <span class="service-connection__acc-name">{connection.name}</span>
			</span>
			<IconButton
				class="service-connection__button"
				onclick={handleDisconnect}
				disabled={pending}
				tooltip="Отключить аккаунт"
			>
				<Unplug size="100%" />
			</IconButton>
		</div>
	{:else if connection?.status === 'revoked'}
		<div class="service-connection__row">
			<span class="service-connection__message">
				Доступ к аккаунту <span class="service-connection__acc-name">{connection.name}</span> нарушен
			</span>
			<IconButton
				class="service-connection__button"
				onclick={handleConnect}
				disabled={pending}
				tooltip="Подключить заново"
			>
				<Repeat size="100%" />
			</IconButton>
			<IconButton
				class="service-connection__button"
				onclick={handleDisconnect}
				disabled={pending}
				tooltip="Отключить аккаунт"
			>
				<Unplug size="100%" />
			</IconButton>
		</div>
	{:else if connection?.status === 'disconnected'}
		<div class="service-connection__row">
			<span class="service-connection__message">Аккаунт не подключен</span>
			<IconButton
				class="service-connection__button"
				onclick={handleConnect}
				disabled={pending}
				tooltip="Подключить аккаунт"
			>
				<Link size="100%" />
			</IconButton>
		</div>
	{:else}
		<span class="service-connection__message">Проверяем подключение…</span>
	{/if}
</div>

<style lang="scss">
	@use './service-connection.scss';
</style>
