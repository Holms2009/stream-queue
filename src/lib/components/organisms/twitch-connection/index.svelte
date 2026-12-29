<script lang="ts">
	import { resolve } from '$app/paths';

	import { ServiceConnection } from '@molecules';
	import { createServiceAuthorization } from '@utils/service-connection/authorization';
	import type { AuthorizationResult } from '@utils/service-connection/types';
	import { disconnectTwitch, getTwitchConnection } from '@utils/twitch/api';
	import type { TwitchConnection as Connection } from '@utils/twitch/types';

	type Props = { connection?: Connection | null };
	let { connection = $bindable(null) }: Props = $props();

	async function loadConnection() {
		try {
			connection = await getTwitchConnection();
			return connection;
		} catch (error) {
			connection = null;
			throw error;
		}
	}

	async function disconnect() {
		await disconnectTwitch();
		connection = { status: 'disconnected' };
	}

	function createAuthorization(onResult: (result: AuthorizationResult) => void) {
		return createServiceAuthorization(resolve('/api/twitch/connect'), 'twitch-auth', onResult);
	}
</script>

<ServiceConnection
	name="Twitch"
	color="#9146ff"
	getConnection={loadConnection}
	{disconnect}
	{createAuthorization}
	initialConnection={connection}
/>
