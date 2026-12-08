<script lang="ts">
	import { CircleUser, Menu } from '@lucide/svelte';
	import { DropdownMenu } from 'bits-ui';
	import { onMount } from 'svelte';

	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';

	import { ConfirmModal } from '@molecules';

	import { logout } from '../../../utils/auth/api';
	import { hideLoader, showLoader } from '../../../utils/global-app-store/index.svelte';

	type Props = {
		class?: string;
		user: Pick<NonNullable<App.Locals['user']>, 'email' | 'displayName' | 'avatar'> | null;
		createQueueDisabled?: boolean;
		onCreateQueue?: () => void;
	};

	let { class: className = '', user, createQueueDisabled = true, onCreateQueue }: Props = $props();
	let logoutConfirmationOpen = $state(false);

	onMount(() => () => hideLoader('logout'));

	async function handleLogout() {
		showLoader('logout');

		try {
			await logout();
			await goto(resolve('/login'));
		} catch (error) {
			console.error('Не удалось выйти из аккаунта:', error);
			hideLoader('logout');
		}
	}

	function confirmLogout() {
		logoutConfirmationOpen = true;
	}
</script>

<div class={['user-menu', className]}>
	<ConfirmModal bind:open={logoutConfirmationOpen} onConfirm={handleLogout} />
	<DropdownMenu.Root>
		<DropdownMenu.Trigger class="user-menu__trigger" aria-label="Меню пользователя">
			<Menu size="100%" />
		</DropdownMenu.Trigger>

		<DropdownMenu.Portal>
			<DropdownMenu.Content class="user-menu__content" side="right" align="start" sideOffset={8}>
				<div class="user-menu__profile">
					{#if user?.avatar}
						<img class="user-menu__avatar" src={user.avatar} alt="" />
					{:else}
						<CircleUser class="user-menu__avatar" size={32} strokeWidth={1.25} />
					{/if}
					<span class="user-menu__name" title={user?.displayName || user?.email}>
						{user?.displayName || user?.email}
					</span>
				</div>

				<DropdownMenu.Item
					class="user-menu__item"
					disabled={createQueueDisabled}
					onSelect={onCreateQueue}
				>
					Новая очередь
				</DropdownMenu.Item>
				<DropdownMenu.Item class="user-menu__item">
					{#snippet child({ props })}
						<a {...props} href={resolve('/(protected)/settings')}>Настройки</a>
					{/snippet}
				</DropdownMenu.Item>
				<DropdownMenu.Item class="user-menu__item user-menu__item_logout" onSelect={confirmLogout}>
					Выйти
				</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Portal>
	</DropdownMenu.Root>
</div>

<style lang="scss">
	@use './user-menu.scss';
</style>
