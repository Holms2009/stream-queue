<script lang="ts">
	import type { TwitchReward } from '@utils/twitch/types';

	type Props = {
		rewards: TwitchReward[];
		trackedRewardIds: string[];
		pending: boolean;
		onSelect: (id: string) => void;
	};

	let { rewards, trackedRewardIds, pending, onSelect }: Props = $props();
</script>

<div class="twitch-rewards">
	{#if rewards.length}
		<p class="twitch-rewards__message">Выберите награды для отслеживания</p>
		<div class="twitch-rewards__list">
			{#each rewards as reward (reward.id)}
				<button
					type="button"
					class={[
						'twitch-rewards__tag',
						trackedRewardIds.includes(reward.id) && 'twitch-rewards__tag_active'
					]}
					onclick={() => onSelect(reward.id)}
					disabled={pending}
				>
					{reward.title}
				</button>
			{/each}
		</div>
	{:else}
		<p class="twitch-rewards__message">На канале пока нет пользовательских наград.</p>
	{/if}
</div>

<style lang="scss">
	@use './twitch-rewards.scss';
</style>
