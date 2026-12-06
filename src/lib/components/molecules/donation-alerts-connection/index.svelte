<script lang="ts">
	import { Link, Unplug } from '@lucide/svelte';
	import { onMount } from 'svelte';

	import { resolve } from '$app/paths';

	import { Button } from '@atoms';
	import {
		disconnectDonationAlerts,
		getDonationAlertsConnection,
		type DonationAlertsConnection
	} from '@utils/donation-alerts/api';
	import { notifyError, notifySuccess, notifyWarning } from '@utils/notifications';

	let connection = $state<DonationAlertsConnection | null>(null);
	let pending = $state(false);
	let unavailable = $state(false);
	let authWindow: Window | null = null;
	let authChannel: BroadcastChannel | null = null;

	async function loadConnection() {
		pending = true;
		unavailable = false;

		try {
			connection = await getDonationAlertsConnection();
		} catch {
			unavailable = true;
		} finally {
			pending = false;
		}
	}

	function handleConnect() {
		if (authWindow && !authWindow.closed) {
			authWindow.focus();
			return;
		}

		authChannel?.close();
		authChannel = new BroadcastChannel('donation-alerts-auth');
		authChannel.addEventListener('message', handleAuthorizationMessage);

		authWindow = window.open(
			resolve('/api/donation-alerts/connect'),
			'donation-alerts-auth',
			'popup,width=685,height=830'
		);

		if (!authWindow) {
			authChannel.close();
			authChannel = null;
			notifyError('Не удалось открыть окно подключения DonationAlerts');
		}
	}

	async function handleDisconnect() {
		pending = true;

		try {
			await disconnectDonationAlerts();

			connection = { status: 'disconnected' };
			unavailable = false;

			notifySuccess('DonationAlerts отключён');
		} catch {
			notifyError('Не удалось отключить DonationAlerts');
		} finally {
			pending = false;
		}
	}

	function handleAuthorizationMessage(event: MessageEvent<unknown>) {
		if (!authWindow || event.origin !== window.location.origin) return;
		if (
			!event.data ||
			typeof event.data !== 'object' ||
			!('type' in event.data) ||
			event.data.type !== 'donation-alerts-auth' ||
			!('result' in event.data)
		) {
			return;
		}

		if (event.data.result === 'connected') {
			notifySuccess('DonationAlerts подключён');
			void loadConnection();
		} else if (event.data.result === 'denied') {
			notifyWarning('Подключение DonationAlerts отменено');
		} else if (event.data.result === 'error') {
			notifyError('Не удалось подключить DonationAlerts');
		} else {
			return;
		}

		authWindow = null;
		authChannel?.close();
		authChannel = null;
	}

	function initialize() {
		void loadConnection();

		return () => authChannel?.close();
	}

	onMount(initialize);
</script>

<div class="donation-alerts-connection">
	{#if unavailable}
		<span class="donation-alerts-connection__message">
			Не удалось получить состояние подключения
		</span>
		<Button onclick={loadConnection} disabled={pending}>Повторить</Button>
		<Button onclick={handleDisconnect} disabled={pending}>Отключить</Button>
	{:else if connection?.status === 'connected'}
		<div class="donation-alerts-connection__row">
			<span class="donation-alerts-connection__message">Подключён: {connection.name}</span>
			<button
				class="donation-alerts-connection__button tooltip tooltip_top"
				onclick={handleDisconnect}
				disabled={pending}
				data-tooltip="Отключить аккаунт"
			>
				<Unplug size="100%" />
			</button>
		</div>
	{:else if connection?.status === 'revoked'}
		<span class="donation-alerts-connection__message">
			Доступ к аккаунту {connection.name} отозван
		</span>

		<Button onclick={handleConnect} disabled={pending}>Подключить заново</Button>
		<Button onclick={handleDisconnect} disabled={pending}>Отключить</Button>
	{:else if connection?.status === 'disconnected'}
		<div class="donation-alerts-connection__row">
			<span class="donation-alerts-connection__message">Аккаунт не подключён</span>
			<button
				class="donation-alerts-connection__button tooltip tooltip_top"
				onclick={handleConnect}
				disabled={pending}
				data-tooltip="Подключить аккаунт"
			>
				<Link size="100%" />
			</button>
		</div>
	{:else}
		<span class="donation-alerts-connection__message">Проверяем подключение…</span>
	{/if}
</div>

<style lang="scss">
	@use './donation-alerts-connection.scss';
</style>
