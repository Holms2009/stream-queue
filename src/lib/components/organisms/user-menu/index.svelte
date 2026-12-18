<script lang="ts">
	import { CircleUser, Menu } from '@lucide/svelte';
	import { DropdownMenu } from 'bits-ui';
	import { onMount } from 'svelte';

	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { PageRouteId } from '$app/types';

	import { Logo } from '@atoms';
	import { ConfirmModal } from '@molecules';

	import { logout } from '../../../utils/auth/api';
	import { hideLoader, showLoader } from '../../../utils/global-app-store/index.svelte';

	type MenuItem = {
		label: string;
		href?: Exclude<PageRouteId, `${string}[${string}`>;
		onSelect?: () => void;
		disabled?: boolean;
		logout?: boolean;
	};

	type Props = {
		class?: string;
		user: Pick<NonNullable<App.Locals['user']>, 'email' | 'displayName' | 'avatar'> | null;
		createQueueDisabled?: boolean;
		onCreateQueue?: () => void;
	};

	let { class: className = '', user, createQueueDisabled = true, onCreateQueue }: Props = $props();
	let logoutConfirmationOpen = $state(false);
	let dropdownOpen = $state(false);
	let items: MenuItem[] = $derived([
		{ label: 'Новая очередь', onSelect: onCreateQueue, disabled: createQueueDisabled },
		{ label: 'Все очереди', disabled: true },
		{ label: 'Виджеты', disabled: true },
		{ label: 'Настройки', href: '/(protected)/settings' },
		{ label: 'Выйти', onSelect: confirmLogout, logout: true }
	]);

	onMount(() => {
		const wideScreen = window.matchMedia('(min-width: 1500px)');
		const closeDropdown = (event: MediaQueryListEvent) => {
			if (event.matches) dropdownOpen = false;
		};

		wideScreen.addEventListener('change', closeDropdown);

		return () => {
			wideScreen.removeEventListener('change', closeDropdown);
			hideLoader('logout');
		};
	});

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

	<nav class="user-menu__desktop">
		<div class="user-menu__logo">
			<Logo size="s" />
		</div>
		{@render profile()}
		<div class="user-menu__list">
			{#each items as item (item.label)}
				{#if item.href}
					<a class="user-menu__item" href={resolve(item.href)}>{item.label}</a>
				{:else}
					<button
						class={['user-menu__item', { 'user-menu__item_logout': item.logout }]}
						disabled={item.disabled}
						onclick={item.onSelect}
					>
						{item.label}
					</button>
				{/if}
			{/each}
		</div>
	</nav>

	<div class="user-menu__dropdown">
		<DropdownMenu.Root bind:open={dropdownOpen}>
			<DropdownMenu.Trigger class="user-menu__trigger" aria-label="Меню пользователя">
				<Menu size="100%" />
			</DropdownMenu.Trigger>

			<DropdownMenu.Portal>
				<DropdownMenu.Content class="user-menu__content" side="right" align="start" sideOffset={8}>
					<div class="user-menu__logo">
						<Logo size="s" />
					</div>
					{@render profile()}

					<div class="user-menu__list">
						{#each items as item (item.label)}
							{#if item.href}
								{@const href = item.href}
								<DropdownMenu.Item class="user-menu__item">
									{#snippet child({ props })}
										<a {...props} href={resolve(href)}>{item.label}</a>
									{/snippet}
								</DropdownMenu.Item>
							{:else}
								<DropdownMenu.Item
									class={['user-menu__item', { 'user-menu__item_logout': item.logout }]}
									disabled={item.disabled}
									onSelect={item.onSelect}
								>
									{item.label}
								</DropdownMenu.Item>
							{/if}
						{/each}
					</div>
				</DropdownMenu.Content>
			</DropdownMenu.Portal>
		</DropdownMenu.Root>
	</div>
</div>

{#snippet profile()}
	<div class="user-menu__profile">
		{#if user?.avatar}
			<img class="user-menu__avatar" src={user.avatar} alt="" />
		{:else}
			<CircleUser class="user-menu__avatar" size={24} strokeWidth={1} />
		{/if}
		<span class="user-menu__name" title={user?.displayName || user?.email}>
			{user?.displayName || user?.email}
		</span>
	</div>
{/snippet}

<style lang="scss">
	@use './user-menu.scss';
</style>
