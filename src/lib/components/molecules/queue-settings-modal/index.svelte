<script lang="ts">
	import { Copy, ExternalLink } from '@lucide/svelte';
	import { untrack } from 'svelte';

	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	import { Button, IconButton, Input, Modal, Textarea } from '@atoms';
	import type { TQueue } from '@db/types';
	import { copyToClipboard } from '@utils';
	import { notifyError, notifySuccess } from '@utils/notifications';
	import { saveQueuePublication } from '@utils/queue/api';
	import { queuePublicationSchema } from '@utils/queue/validation';

	type Props = { open?: boolean; queue: TQueue };

	let { open = $bindable(false), queue }: Props = $props();
	let queueId = $derived(queue.id);
	let title = $state('');
	let description = $state('');
	let pending = $state(false);
	let publicId = $derived(queue.publicId);
	let url = $derived(new URL(resolve('/queues/[publicId]', { publicId }), page.url.origin).href);

	$effect(() => {
		if (!open || !queueId) return;

		untrack(() => {
			title = queue.title ?? '';
			description = queue.description ?? '';
		});
	});

	async function handleSave(event: SubmitEvent) {
		event.preventDefault();

		if (pending) return;

		const parsed = queuePublicationSchema.safeParse({ title, description: description || null });

		if (!parsed.success) return;

		pending = true;

		try {
			const savingQueueId = queueId;
			await saveQueuePublication(savingQueueId, parsed.data);

			notifySuccess('Настройки очереди сохранены');
		} catch (error) {
			console.error('Не удалось сохранить настройки очереди:', error);
			notifyError('Не удалось сохранить настройки очереди');
			pending = false;
			return;
		}

		try {
			await refreshAll();
		} catch (error) {
			console.error('Не удалось обновить очередь:', error);
		} finally {
			pending = false;
		}
	}

	async function handleCopy() {
		try {
			await copyToClipboard(url);
			notifySuccess('Ссылка скопирована');
		} catch (error) {
			console.error('Не удалось скопировать ссылку очереди:', error);
			notifyError('Не удалось скопировать ссылку');
		}
	}
</script>

<Modal bind:open title="Настройки очереди">
	<form class="queue-settings-modal__form" onsubmit={handleSave} novalidate>
		<div class="queue-settings-modal__row">
			<label class="queue-settings-modal__label" for="queue-title">Название</label>
			<Input bind:value={title} class="queue-settings-modal__input" id="queue-title" />
		</div>
		<div class="queue-settings-modal__row">
			<label class="queue-settings-modal__label" for="queue-description"> Описание </label>
			<Textarea
				bind:value={description}
				class="queue-settings-modal__input"
				id="queue-description"
				rows={6}
			/>
		</div>
		<div class="queue-settings-modal__row">
			<span class="queue-settings-modal__label">Ссылка публичной страницы</span>
			<div class="queue-settings-modal__public-link">
				<span class="queue-settings-modal__url">{url}</span>
				<IconButton
					class="queue-settings-modal__action"
					onclick={handleCopy}
					tooltip="Скопировать ссылку"
				>
					<Copy size="100%" />
				</IconButton>
				<a
					href={resolve('/queues/[publicId]', { publicId })}
					target="_blank"
					rel="noopener noreferrer"
				>
					<IconButton class="queue-settings-modal__action" tooltip="Открыть страницу">
						<ExternalLink size="100%" />
					</IconButton>
				</a>
			</div>
		</div>

		<Button type="submit" disabled={pending}>Сохранить</Button>
	</form>
</Modal>

<style lang="scss">
	@use './queue-settings-modal.scss';
</style>
