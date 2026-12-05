<script lang="ts">
	import { quadOut } from 'svelte/easing';
	import { scale } from 'svelte/transition';

	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';

	import { Loader } from '@atoms';
	import {
		ActiveRequestCard,
		ConfirmModal,
		CreateQueueModal,
		EmptyRequestCard,
		RequestSwitchModal
	} from '@molecules';
	import { RequestAddForm, RequestsList, UserMenu } from '@organisms';
	import type { RequestStatus } from '@server/request';

	import { getVerbForm } from '../../lib/utils';
	import { logout } from '../../lib/utils/auth/api';
	import { createQueue } from '../../lib/utils/queue/api';
	import {
		countQueueRequests,
		getActiveRequest,
		getRequestMove,
		getRequestStatusChange,
		getRequestSwitchChanges,
		getRequestUrgencyChange,
		hasUnfinishedQueueRequests,
		sortQueueRequests
	} from '../../lib/utils/request';
	import { createRequestQueue } from '../../lib/utils/request/queue.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let pendingLogout = $state(false);

	async function handleLogout() {
		if (pendingLogout) return;
		pendingLogout = true;
		try {
			await logout();
			window.location.assign(resolve('/login'));
		} catch (error) {
			console.error('Не удалось выйти из аккаунта:', error);
			pendingLogout = false;
		}
	}

	const requestQueue = createRequestQueue({ getSnapshot: getQueueSnapshot, refresh: refreshAll });
	let optimisticRequests = $derived(requestQueue.requests);
	let activeRequest = $derived(getActiveRequest(optimisticRequests));
	let queueRequests = $derived(sortQueueRequests(optimisticRequests));

	function getQueueSnapshot() {
		return { queueId: data.queue.id, requests: data.requests };
	}

	let counters = $derived(countQueueRequests(queueRequests));
	let pendingConfirmation = $state<(() => void) | null>(null);
	let selectedRequestId = $state<number | null>(null);
	let createQueueModalOpen = $state(false);
	let creatingQueue = $state(false);
	let hasUnfinishedRequests = $derived(hasUnfinishedQueueRequests(optimisticRequests));

	function openCreateQueueModal() {
		createQueueModalOpen = true;
	}

	async function handleCreateQueue() {
		if (creatingQueue || requestQueue.hasPending) return;

		creatingQueue = true;

		try {
			await createQueue();
			await refreshAll();
		} catch (error) {
			console.error('Не удалось создать очередь:', error);
		} finally {
			creatingQueue = false;
		}
	}

	function handleMoveRequest(requestId: number, position?: number) {
		const move = getRequestMove({ requests: queueRequests, requestId, position });

		if (!move) return;

		requestQueue.enqueue({ type: 'move', change: move });
	}

	function handleChangeUrgency(requestId: number, isUrgent: boolean) {
		requestConfirmation(requestId, isUrgent ? 'urgent' : 'normal');
	}

	function handleSwitchRequest(status: 'completed' | 'deferred') {
		if (selectedRequestId !== null) switchRequest(selectedRequestId, status);

		selectedRequestId = null;
	}

	function switchRequest(requestId: number, status: 'completed' | 'deferred') {
		const changes = getRequestSwitchChanges({ activeRequest, queueRequests, requestId, status });
		requestQueue.enqueue({ type: 'statuses', changes });
	}

	function handleChangeRequestStatus(requestId: number, status: RequestStatus) {
		if (status === 'active') {
			if (activeRequest) {
				selectedRequestId = requestId;
			} else {
				switchRequest(requestId, 'completed');
			}

			return;
		}

		const change = getRequestStatusChange({
			requests: optimisticRequests,
			queueRequests,
			requestId,
			status
		});

		requestQueue.enqueue({ type: 'statuses', changes: [change] });
	}

	function requestConfirmation(requestId: number, action: 'deleted' | 'urgent' | 'normal') {
		pendingConfirmation = () => {
			if (action === 'deleted') {
				handleChangeRequestStatus(requestId, 'deleted');
			} else {
				const change = getRequestUrgencyChange({
					requests: queueRequests,
					requestId,
					isUrgent: action === 'urgent'
				});

				if (change) requestQueue.enqueue({ type: 'urgency', change });
			}

			pendingConfirmation = null;
		};
	}

	function handleRemoveRequest(requestId: number) {
		requestConfirmation(requestId, 'deleted');
	}

	function handleCompleteAndTakeNext() {
		const request = queueRequests[0];

		if (request) {
			switchRequest(request.id, 'completed');
		} else if (activeRequest) {
			void handleChangeRequestStatus(activeRequest.id, 'completed');
		}
	}

	function handleDeferActiveRequest() {
		if (activeRequest) handleChangeRequestStatus(activeRequest.id, 'deferred');
	}

	function handleCompleteActiveRequest() {
		if (activeRequest) handleChangeRequestStatus(activeRequest.id, 'completed');
	}

	$inspect(pendingConfirmation);
</script>

<svelte:head>
	<title>Stream Queue</title>
</svelte:head>

<section class="main">
	{#if pendingLogout}<Loader />{/if}

	<UserMenu
		class="main__user-menu"
		user={data.user}
		createQueueDisabled={!data.requests.length || creatingQueue || requestQueue.hasPending}
		onCreateQueue={openCreateQueueModal}
		onLogout={handleLogout}
	/>

	<div class="main__card-wrapper">
		{#key activeRequest?.id ?? 'empty'}
			<div
				class="main__card-transition-wrapper"
				transition:scale={{ start: 0.5, duration: 300, easing: quadOut }}
			>
				{#if activeRequest}
					<ActiveRequestCard
						class="main__active-request"
						data={activeRequest}
						canTakeNext={queueRequests.length > 0}
						disabled={creatingQueue || requestQueue.interactionDisabled}
						onNext={handleCompleteAndTakeNext}
						onDefer={handleDeferActiveRequest}
						onComplete={handleCompleteActiveRequest}
					/>
				{:else}
					<EmptyRequestCard
						canTakeRequest={queueRequests.length > 0}
						disabled={creatingQueue || requestQueue.interactionDisabled}
						onButtonClick={handleCompleteAndTakeNext}
					/>
				{/if}
			</div>
		{/key}
	</div>

	<div class="main__list-header">
		<span class="main__list-header-label">Очередь</span>
		<div class="main__counters">
			<span class="main__list-header-label">
				{counters.waiting}
				{getVerbForm(counters.waiting, 'ожидает', 'ожидают')}
			</span>

			{#if counters.deferred}
				<span class="main__list-header-label">
					{counters.deferred}
					{getVerbForm(counters.deferred, 'отложен', 'отложено')}
				</span>
			{/if}
		</div>
	</div>

	<div class="main__border"></div>
	<RequestsList
		requests={queueRequests}
		disabled={creatingQueue || requestQueue.interactionDisabled}
		dragDisabled={creatingQueue || requestQueue.dragDisabled}
		onMove={handleMoveRequest}
		onRemove={handleRemoveRequest}
		onChangeStatus={handleChangeRequestStatus}
		onChangeUrgency={handleChangeUrgency}
	/>
	<div class="main__border main__border_bottom"></div>
	<RequestAddForm class="main__request-add-form" queueId={data.queue.id} />

	<RequestSwitchModal
		open={selectedRequestId !== null}
		onSelect={handleSwitchRequest}
		onClose={() => (selectedRequestId = null)}
	/>
	<CreateQueueModal
		bind:open={createQueueModalOpen}
		onConfirm={handleCreateQueue}
		{hasUnfinishedRequests}
	/>
	<ConfirmModal
		open={pendingConfirmation !== null}
		onConfirm={() => pendingConfirmation?.()}
		onClose={() => (pendingConfirmation = null)}
	/>
</section>

<style lang="scss">
	@use './page.scss';
</style>
