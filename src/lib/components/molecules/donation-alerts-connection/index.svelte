<script lang="ts">
	import { Link, Repeat, Unplug } from '@lucide/svelte';
	import { onMount } from 'svelte';

	import {
		disconnectDonationAlerts,
		getDonationAlertsConnection,
		type DonationAlertsConnection
	} from '@utils/donation-alerts/api';
	import { createDonationAlertsAuthorization } from '@utils/donation-alerts/authorization';
	import { notifyError, notifySuccess, notifyWarning } from '@utils/notifications';

	let connection = $state<DonationAlertsConnection | null>(null);
	let pending = $state(false);
	let unavailable = $state(false);
	const authorization = createDonationAlertsAuthorization(handleAuthorizationResult);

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
		if (!authorization.open()) notifyError('Не удалось открыть окно подключения DonationAlerts');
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

	function handleAuthorizationResult(result: 'connected' | 'denied' | 'error') {
		if (result === 'connected') {
			notifySuccess('DonationAlerts подключён');
			void loadConnection();
		} else if (result === 'denied') {
			notifyWarning('Подключение DonationAlerts отменено');
		} else if (result === 'error') {
			notifyError('Не удалось подключить DonationAlerts');
		}
	}

	function initialize() {
		void loadConnection();

		return authorization.close;
	}

	onMount(initialize);
</script>

<div class="donation-alerts-connection">
	{#if unavailable}
		<div class="donation-alerts-connection__row">
			<span class="donation-alerts-connection__message">
				Не удалось получить состояние подключения
			</span>
			<button
				class="donation-alerts-connection__button tooltip tooltip_top"
				onclick={loadConnection}
				disabled={pending}
				data-tooltip="Повторить"
			>
				<Repeat size="100%" />
			</button>
			<button
				class="donation-alerts-connection__button tooltip tooltip_top"
				onclick={handleDisconnect}
				disabled={pending}
				data-tooltip="Отключить аккаунт"
			>
				<Unplug size="100%" />
			</button>
		</div>
	{:else if connection?.status === 'connected'}
		<div class="donation-alerts-connection__row">
			<span class="donation-alerts-connection__message">
				Подключен <span class="donation-alerts-connection__acc-name">{connection.name}</span>
			</span>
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
		<div class="donation-alerts-connection__row">
			<span class="donation-alerts-connection__message">
				Доступ к аккаунту <span class="donation-alerts-connection__acc-name"> Banifator </span> нарушен
			</span>

			<button
				class="donation-alerts-connection__button tooltip tooltip_top"
				onclick={handleConnect}
				disabled={pending}
				data-tooltip="Подключить заново"
			>
				<Repeat size="100%" />
			</button>
			<button
				class="donation-alerts-connection__button tooltip tooltip_top"
				onclick={handleDisconnect}
				disabled={pending}
				data-tooltip="Отключить аккаунт"
			>
				<Unplug size="100%" />
			</button>
		</div>
	{:else if connection?.status === 'disconnected'}
		<div class="donation-alerts-connection__row">
			<span class="donation-alerts-connection__message">Аккаунт не подключен</span>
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
