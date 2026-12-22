<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Пользователи — Stream Queue</title>
</svelte:head>

<section class="admin">
	<h1 class="admin__title">Пользователи</h1>
	<div class="admin__table-wrapper">
		<table class="admin__table">
			<thead>
				<tr>
					<th>ID</th>
					<th>Имя</th>
					<th>Email</th>
					<th>Почта подтверждена</th>
					<th>Дата регистрации</th>
					<th>Администратор</th>
				</tr>
			</thead>
			<tbody>
				{#each data.users as user (user.id)}
					<tr>
						<td>{user.id}</td>
						<td>{user.displayName || '—'}</td>
						<td>{user.email}</td>
						<td>{user.emailVerified ? 'Да' : 'Нет'}</td>
						<td>{user.createdAt.toLocaleDateString('ru-RU', { timeZone: 'UTC' })}</td>
						<td>{user.isAdmin ? 'Да' : 'Нет'}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>

<style lang="scss">
	@use './page.scss';
</style>
