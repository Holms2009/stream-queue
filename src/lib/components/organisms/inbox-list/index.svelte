<script lang="ts">
	import { Bell } from '@lucide/svelte';
	import { Popover } from 'bits-ui';
	import { onMount } from 'svelte';
	import { flip } from 'svelte/animate';

	import { invalidate, refreshAll } from '$app/navigation';

	import { InboxCard } from '@atoms';
	import type { TDonationAlertsDonation } from '@db/types';
	import { ConfirmModal, MessageLinksModal, ReplaceFormModal } from '@molecules';
	import { onEventsConnect, subscribeToEvent } from '@utils/events';
	import { getRequestForm, setRequestForm } from '@utils/global-app-store/index.svelte';
	import type { MessageLink, MessageRequestLink, TInboxMessage } from '@utils/inbox';
	import { createDonationRequests, deleteDonation, markDonationRead } from '@utils/inbox/api';
	import { notifyError } from '@utils/notifications';

	type Props = { class?: string; donations: TDonationAlertsDonation[]; queueId: number };

	let { class: className = '', donations, queueId }: Props = $props();
	let pendingDelete = $state<TInboxMessage | null>(null);
	let pendingMessage = $state<TInboxMessage | null>(null);
	let linksMessage = $state<TInboxMessage | null>(null);
	let links = $state<MessageRequestLink[]>([]);
	let useVideoTitles = $state(true);
	let creating = $state(false);
	let popoverOpen = $state(false);
	let items = $derived([...donations].sort(compareDonations).map(toInboxMessage));
	let hasNewMessages = $derived(items.some((item) => item.isNew));

	function handleCreate(message: TInboxMessage, foundLinks: MessageLink[]) {
		if (foundLinks.length) {
			links = foundLinks.map((link) => ({ ...link, isUrgent: false }));
			useVideoTitles = true;
			linksMessage = message;
			return;
		}

		sendToForm(message);
	}

	function sendToForm(message: TInboxMessage) {
		linksMessage = null;
		const form = getRequestForm();

		if (form.title || form.viewerName || form.isUrgent) {
			pendingMessage = message;
			return;
		}

		fillForm(message);
	}

	function fillForm(message: TInboxMessage) {
		setRequestForm({ title: message.message, viewerName: message.username, isUrgent: false });

		pendingMessage = null;

		if (message.isNew) void markRead(message.id);
	}

	async function markRead(id: number) {
		try {
			await markDonationRead(id);
			await invalidate('app:donations');
		} catch (error) {
			console.error('Не удалось обновить сообщение:', error);
			notifyError('Не удалось обновить сообщение. Попробуйте ещё раз.');
		}
	}

	async function createRequests() {
		const message = linksMessage;

		if (!message || creating) return;

		creating = true;

		try {
			await createDonationRequests({ id: message.id, queueId, useVideoTitles, links });
		} catch (error) {
			console.error('Не удалось создать заказы из сообщения:', error);
			notifyError('Не удалось создать заказы. Попробуйте ещё раз.');

			creating = false;
			return;
		}

		linksMessage = null;
		creating = false;

		try {
			await refreshAll();
		} catch (error) {
			console.error('Не удалось обновить данные:', error);
			notifyError('Заказы созданы, но обновить данные не удалось. Перезагрузите страницу.');
		}
	}

	async function confirmDelete() {
		const message = pendingDelete;

		if (!message) return;

		const donation = donations.find((item) => item.id === message.id);

		donations = donations.filter((item) => item.id !== message.id);

		try {
			await deleteDonation(message.id);
		} catch (error) {
			if (donation && !donations.some((item) => item.id === message.id)) {
				donations = [...donations, donation];
			}

			console.error('Не удалось удалить сообщение:', error);
			notifyError('Не удалось удалить сообщение. Попробуйте ещё раз.');

			return;
		}

		try {
			await invalidate('app:donations');
		} catch (error) {
			console.error('Не удалось обновить сообщения:', error);
			notifyError('Не удалось обновить сообщения. Попробуйте перезагрузить страницу.');
		}
	}

	function toInboxMessage(donation: TDonationAlertsDonation): TInboxMessage {
		return {
			id: donation.id,
			provider: 'donation-alerts',
			username: donation.username,
			message: donation.message,
			time: donation.donationTime,
			isNew: donation.isNew,
			donation: { amount: donation.amount, currency: donation.currency }
		};
	}

	function compareDonations(a: TDonationAlertsDonation, b: TDonationAlertsDonation) {
		const first = BigInt(a.donationId);
		const second = BigInt(b.donationId);

		return first === second ? 0 : first > second ? -1 : 1;
	}

	function receiveDonation(data: unknown) {
		if (
			!data ||
			typeof data !== 'object' ||
			!('id' in data) ||
			typeof data.id !== 'number' ||
			!('donationId' in data) ||
			typeof data.donationId !== 'string'
		) {
			return;
		}

		const donation = data as TDonationAlertsDonation;

		if (!donations.some((item) => item.id === donation.id)) {
			donations = [...donations, donation];
		}
	}

	function syncDonations() {
		void invalidate('app:donations').catch((error: unknown) => {
			console.error('Не удалось обновить донаты:', error);
		});
	}

	onMount(() => {
		const wideScreen = window.matchMedia('(min-width: 1500px)');
		const closePopover = (event: MediaQueryListEvent) => {
			if (event.matches) popoverOpen = false;
		};
		wideScreen.addEventListener('change', closePopover);

		const unsubscribe = subscribeToEvent('donation-alerts:donation', receiveDonation);
		const unsubscribeConnect = onEventsConnect(syncDonations);

		return () => {
			wideScreen.removeEventListener('change', closePopover);
			unsubscribe();
			unsubscribeConnect();
		};
	});
</script>

<Popover.Root bind:open={popoverOpen}>
	{#if !popoverOpen}
		<aside class={['inbox-list', 'inbox-list_desktop', className]}>
			{@render list()}
		</aside>
	{/if}

	<Popover.Trigger class={['inbox-list__trigger', className]} aria-label="Входящие">
		<Bell size="100%" />
		{#if hasNewMessages}<span class="inbox-list__marker"></span>{/if}
	</Popover.Trigger>
	<Popover.Portal>
		<Popover.Content class="inbox-list__popover" side="left" align="start" sideOffset={8}>
			<aside class="inbox-list inbox-list_popup">
				{@render list()}
			</aside>
		</Popover.Content>
	</Popover.Portal>
</Popover.Root>

{#snippet list()}
	<div class="inbox-list__header">
		<h4 class="inbox-list__title">Входящие</h4>
	</div>
	{#if items.length}
		<div class="inbox-list__items">
			{#each items as donation (donation.id)}
				<div animate:flip={{ duration: 300 }}>
					<InboxCard
						data={donation}
						onCreate={(foundLinks) => handleCreate(donation, foundLinks)}
						onDelete={() => (pendingDelete = donation)}
					/>
				</div>
			{/each}
		</div>
	{:else}
		<p class="inbox-list__empty">Пока нет донатов или&nbsp;сообщений</p>
	{/if}
{/snippet}

<ConfirmModal
	open={pendingDelete !== null}
	title="Удалить сообщение?"
	onConfirm={confirmDelete}
	onClose={() => (pendingDelete = null)}
/>
<MessageLinksModal
	open={linksMessage !== null}
	bind:links
	bind:useVideoTitles
	pending={creating}
	onConfirm={createRequests}
	onForm={() => {
		if (linksMessage) sendToForm(linksMessage);
	}}
	onClose={() => (linksMessage = null)}
/>
<ReplaceFormModal
	open={pendingMessage !== null}
	onConfirm={() => {
		if (pendingMessage) fillForm(pendingMessage);
	}}
	onClose={() => (pendingMessage = null)}
/>

<style lang="scss">
	@use './inbox-list.scss';
</style>
