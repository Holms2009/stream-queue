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
	import {
		applyStatusChanges,
		countQueueRequests,
		getActiveRequest,
		getDisplayedQueueRequests,
		getNextRequestPosition,
		hasUnfinishedQueueRequests,
		sameRequestGroup,
		type DragRequest,
		type RequestMove,
		type StatusChange,
		type UrgencyChange
	} from '../../lib/utils/request';
	import {
		changeRequestUrgency,
		moveRequest as saveRequestMove,
		updateRequestStatuses
	} from '../../lib/utils/request/api';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let pendingLogout = $state(false);

	async function handleLogout() {
		if (pendingLogout) return;
		pendingLogout = true;
		try {
			const response = await fetch('/api/logout', { method: 'POST' });
			if (!response.ok) throw new Error('Не удалось выйти из аккаунта');
			window.location.assign(resolve('/login'));
		} catch (error) {
			console.error('Не удалось выйти из аккаунта:', error);
			pendingLogout = false;
		}
	}

	let pendingStatuses = $state<StatusChange[][]>([]);
	let savingStatuses = false;
	let optimisticRequests = $derived(applyStatusChanges(data.requests, pendingStatuses));
	let activeRequest = $derived(getActiveRequest(optimisticRequests));
	let pendingMoves = $state<RequestMove[]>([]);
	let pendingUrgency = $state<UrgencyChange | null>(null);
	let savingMoves = $state(false);
	let queueRequests = $derived(
		getDisplayedQueueRequests(optimisticRequests, pendingUrgency, pendingMoves)
	);
	let dragPreview = $state<DragRequest[] | null>(null);
	let displayedRequests: DragRequest[] = $derived(dragPreview ?? queueRequests);

	let counters = $derived(countQueueRequests(queueRequests));
	let switchModalOpen = $state(false);
	let pendingConfirmation = $state<(() => void) | null>(null);
	let selectedRequestId = $state<number | null>(null);
	let createQueueModalOpen = $state(false);
	let creatingQueue = $state(false);
	let hasUnfinishedRequests = $derived(hasUnfinishedQueueRequests(optimisticRequests));

	function openCreateQueueModal() {
		createQueueModalOpen = true;
	}

	async function handleCreateQueue() {
		if (creatingQueue) return;

		creatingQueue = true;

		try {
			const response = await fetch('/api/queues', { method: 'POST' });

			if (!response.ok) throw await response.json();

			await refreshAll();
		} catch (error) {
			console.error('Не удалось создать очередь:', error);
		} finally {
			creatingQueue = false;
		}
	}

	async function saveMoves() {
		if (savingMoves) return;

		let saved = 0;
		savingMoves = true;

		try {
			while (saved < pendingMoves.length) {
				await saveRequestMove({ queueId: data.queue.id, ...pendingMoves[saved] });
				saved++;
			}

			await refreshAll();

			pendingMoves = pendingMoves.slice(saved);
		} catch (error) {
			console.error('Не удалось переместить заказ:', error);
			pendingMoves = [];
			dragPreview = null;

			try {
				await refreshAll();
			} catch (refreshError) {
				console.error('Не удалось обновить очередь:', refreshError);
			}
		} finally {
			savingMoves = false;

			if (pendingMoves.length) void saveMoves();
		}
	}

	function handleMoveRequest(requestId: number, position?: number) {
		const request = queueRequests.find((item) => item.id === requestId);

		if (!request) return;

		const targetPosition =
			position ?? queueRequests.filter((item) => sameRequestGroup(item, request)).length;

		pendingMoves = [...pendingMoves, { requestId, position: targetPosition }];

		void saveMoves();
	}

	function handlePreviewChange(items: DragRequest[] | null) {
		dragPreview = items;
	}

	async function handleChangeUrgency(requestId: number, isUrgent: boolean) {
		if (pendingUrgency || savingMoves) return;

		const request = queueRequests.find((item) => item.id === requestId);

		if (!request || request.isUrgent === isUrgent) return;

		pendingUrgency = {
			requestId,
			isUrgent,
			position:
				request.status === 'waiting'
					? getNextRequestPosition(queueRequests, 'waiting', isUrgent)
					: request.position
		};
		try {
			await changeRequestUrgency({ queueId: data.queue.id, requestId, isUrgent });
			await refreshAll();
		} catch (error) {
			console.error('Не удалось изменить срочность заказа:', error);

			try {
				await refreshAll();
			} catch (refreshError) {
				console.error('Не удалось обновить очередь:', refreshError);
			}
		} finally {
			pendingUrgency = null;
		}
	}

	function handleSwitchRequest(status: 'completed' | 'deferred') {
		if (selectedRequestId !== null) switchRequest(selectedRequestId, status);

		selectedRequestId = null;
	}

	function handleTakeNext() {
		const request = queueRequests[0];

		if (request) switchRequest(request.id, 'completed');
	}

	async function saveStatuses() {
		if (savingStatuses) return;

		let saved = 0;
		savingStatuses = true;

		try {
			while (saved < pendingStatuses.length) {
				await updateRequestStatuses({ queueId: data.queue.id, changes: pendingStatuses[saved] });
				saved++;
			}

			await refreshAll();

			pendingStatuses = pendingStatuses.slice(saved);
		} catch (error) {
			console.error('Не удалось изменить статус заказа:', error);
			pendingStatuses = [];

			try {
				await refreshAll();
			} catch (refreshError) {
				console.error('Не удалось обновить очередь:', refreshError);
			}
		} finally {
			savingStatuses = false;

			if (pendingStatuses.length) void saveStatuses();
		}
	}

	function enqueueStatuses(changes: StatusChange[]) {
		pendingStatuses = [...pendingStatuses, changes];
		void saveStatuses();
	}

	function switchRequest(requestId: number, status: 'completed' | 'deferred') {
		const changes: StatusChange[] = [];

		if (activeRequest) {
			changes.push({
				requestId: activeRequest.id,
				status,
				position: status === 'deferred' ? getNextRequestPosition(queueRequests, 'deferred') : null
			});
		}

		changes.push({ requestId, status: 'active', position: null });
		enqueueStatuses(changes);
	}

	function handleChangeRequestStatus(requestId: number, status: RequestStatus) {
		if (status === 'active') {
			if (activeRequest) {
				selectedRequestId = requestId;
				switchModalOpen = true;
			} else {
				switchRequest(requestId, 'completed');
			}

			return;
		}

		const request = optimisticRequests.find((item) => item.id === requestId);
		const position =
			status === 'waiting' || status === 'deferred'
				? getNextRequestPosition(queueRequests, status, request?.isUrgent)
				: null;

		enqueueStatuses([{ requestId, status, position }]);
	}

	function requestConfirmation(requestId: number, status: Exclude<RequestStatus, 'active'>) {
		pendingConfirmation = () => {
			void handleChangeRequestStatus(requestId, status);
			pendingConfirmation = null;
		};
	}

	function handleRemoveRequest(requestId: number) {
		requestConfirmation(requestId, 'deleted');
	}

	function handleCompleteAndTakeNext() {
		if (queueRequests.length) {
			handleTakeNext();
		} else if (activeRequest) {
			void handleChangeRequestStatus(activeRequest.id, 'completed');
		}
	}
</script>

<svelte:head>
	<title>Stream Queue</title>
</svelte:head>

<section class="main">
	{#if pendingLogout}<Loader />{/if}

	<UserMenu
		class="main__user-menu"
		user={data.user}
		createQueueDisabled={!data.requests.length ||
			creatingQueue ||
			savingMoves ||
			pendingUrgency !== null}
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
						disabled={savingMoves || pendingUrgency !== null}
						onNext={handleCompleteAndTakeNext}
						onDefer={() => handleChangeRequestStatus(activeRequest.id, 'deferred')}
						onComplete={() => handleChangeRequestStatus(activeRequest.id, 'completed')}
					/>
				{:else}
					<EmptyRequestCard
						canTakeRequest={queueRequests.length > 0}
						disabled={savingMoves || pendingUrgency !== null}
						onButtonClick={handleTakeNext}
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
		items={displayedRequests}
		disabled={savingMoves || pendingUrgency !== null}
		dragDisabled={pendingUrgency !== null}
		onPreviewChange={handlePreviewChange}
		onMove={handleMoveRequest}
		onRemove={handleRemoveRequest}
		onChangeStatus={handleChangeRequestStatus}
		onChangeUrgency={handleChangeUrgency}
	/>
	<div class="main__border main__border_bottom"></div>
	<RequestAddForm class="main__request-add-form" queueId={data.queue.id} />

	<RequestSwitchModal bind:open={switchModalOpen} onSelect={handleSwitchRequest} />
	<CreateQueueModal
		bind:open={createQueueModalOpen}
		{hasUnfinishedRequests}
		onConfirm={handleCreateQueue}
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
