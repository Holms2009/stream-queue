<script lang="ts">
	import { resolve } from '$app/paths';

	import { ServiceConnection } from '@molecules';
	import { createServiceAuthorization } from '@utils/service-connection/authorization';
	import type { AuthorizationResult } from '@utils/service-connection/types';
	import { disconnectTwitch, getTwitchConnection } from '@utils/twitch/api';

	function createAuthorization(onResult: (result: AuthorizationResult) => void) {
		return createServiceAuthorization(resolve('/api/twitch/connect'), 'twitch-auth', onResult);
	}
</script>

<ServiceConnection
	name="Twitch"
	color="#9146ff"
	getConnection={getTwitchConnection}
	disconnect={disconnectTwitch}
	{createAuthorization}
/>
