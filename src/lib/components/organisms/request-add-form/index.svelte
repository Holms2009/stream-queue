<script lang="ts">
	import { Plus } from '@lucide/svelte';
	import { onDestroy, untrack } from 'svelte';
	import { slide } from 'svelte/transition';
	import { z } from 'zod';

	import { enhance, type SubmitFunction } from '$app/forms';

	import { Button, Checkbox, Input } from '@atoms';

	import type { AppErrors } from '../../../utils/errors';
	import { getRequestForm, setRequestForm } from '../../../utils/global-app-store/index.svelte';
	import { createRequestSchema } from '../../../utils/request/validation';
	import { getYouTubeVideoId } from '../../../utils/youtube';

	type Props = { class?: string; queueId: number };

	let { class: className = '', queueId }: Props = $props();

	let values = $derived(getRequestForm());
	let fieldErrors = $state<Record<string, string[]>>({});
	let pending = $state(false);
	let titlePending = $state(false);
	let videoTitle = $state('');
	let videoUrl = $state('');
	let useVideoTitle = $state(true);
	let titleRequest = 0;

	onDestroy(() => {
		titleRequest++;
		setRequestForm({ title: '', viewerName: '', isUrgent: false });
	});

	$effect(() => {
		const title = values.title;
		untrack(() => void updateTitle(title));
	});

	$effect(() => {
		const currentValues = values;
		if (currentValues) fieldErrors = {};
	});

	function clearFieldError(event: Event & { currentTarget: HTMLInputElement }) {
		delete fieldErrors[event.currentTarget.name];
	}

	async function updateTitle(value: string) {
		const requestId = ++titleRequest;

		videoTitle = '';
		videoUrl = '';
		useVideoTitle = true;
		titlePending = false;

		if (value.length > 2048 || !URL.canParse(value)) return;

		const videoId = getYouTubeVideoId(value);

		if (!videoId) return;

		videoUrl = value;
		titlePending = true;

		try {
			const response = await fetch('/api/youtube/title', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ videoId })
			});

			if (!response.ok) return;

			const data = await response.json();

			if (requestId === titleRequest && typeof data.title === 'string') videoTitle = data.title;
		} catch {
			return;
		} finally {
			if (requestId === titleRequest) titlePending = false;
		}
	}

	const formEnhancement: SubmitFunction<
		{ status: 'success' },
		{ status: 'invalid' | 'error'; errors: AppErrors }
	> = ({ cancel, formData }) => {
		const title = useVideoTitle && videoTitle ? videoTitle : values.title;
		const validation = createRequestSchema.safeParse({
			...values,
			title,
			...(videoUrl ? { url: videoUrl } : {})
		});
		fieldErrors = {};

		if (!validation.success) {
			fieldErrors = z.flattenError(validation.error).fieldErrors;
			cancel();
			return;
		}

		formData.set('title', title);

		if (videoUrl) formData.set('url', videoUrl);

		const submittedValues = values;
		const snapshot = { ...values };
		pending = true;

		function isCurrentSubmission() {
			return (
				getRequestForm() === submittedValues &&
				values.title === snapshot.title &&
				values.viewerName === snapshot.viewerName &&
				values.isUrgent === snapshot.isUrgent
			);
		}

		return async ({ result, update }) => {
			try {
				if (result.type === 'success') {
					await update({ reset: false });
					if (!isCurrentSubmission()) return;

					setRequestForm({ title: '', viewerName: '', isUrgent: false });
					titleRequest++;
					titlePending = false;
					videoTitle = '';
					videoUrl = '';
					useVideoTitle = true;
				} else if (result.type === 'failure') {
					if (!isCurrentSubmission()) return;
					const formError = result.data?.errors.formErrors[0];

					if (formError) console.error(formError);

					fieldErrors = result.data?.errors.fieldErrors ?? {};
				} else if (result.type === 'redirect') {
					await update();
				} else {
					console.error('Не удалось добавить заказ:', result.error);
				}
			} finally {
				pending = false;
			}
		};
	};
</script>

<form
	class={['request-add-form', className]}
	method="POST"
	action="?/addRequest"
	novalidate
	use:enhance={formEnhancement}
>
	<input type="hidden" name="queueId" value={queueId} />
	<div class="request-add-form__header">
		<h5 class="request-add-form__title">Новый заказ:</h5>
		<div class="request-add-form__options">
			<Checkbox bind:checked={values.isUrgent} name="isUrgent" label="Срочный" />
		</div>
	</div>
	<div class="request-add-form__inputs-wrapper">
		<Input
			class="request-add-form__title-input"
			name="title"
			bind:value={values.title}
			error={fieldErrors.title?.[0]}
			oninput={clearFieldError}
			loading={titlePending}
			placeholder="Клип, игра или другой заказ"
			autocomplete="off"
		/>
		{#if videoTitle}
			<div class="request-add-form__video-title" transition:slide>
				<Checkbox
					bind:checked={useVideoTitle}
					name="use-video-title"
					label="Использовать название ролика"
				/>
				<p class="request-add-form__video-title-text">{videoTitle}</p>
			</div>
		{/if}
		<Input
			class="request-add-form__name-input"
			name="viewerName"
			bind:value={values.viewerName}
			error={fieldErrors.viewerName?.[0]}
			oninput={clearFieldError}
			placeholder="Ник зрителя"
			autocomplete="off"
		/>
		<Button class="request-add-form__button" type="submit" disabled={pending}>
			<Plus class="request-add-form__icon" size={18} />
			Добавить
		</Button>
	</div>
</form>

<style lang="scss">
	@use './request-add-form.scss';
</style>
