<script lang="ts">
	import { resolve } from '$app/paths';

	import { ServiceConnection } from '@molecules';
	import {
		disconnectDonationAlerts,
		getDonationAlertsConnection
	} from '@utils/donation-alerts/api';
	import { createServiceAuthorization } from '@utils/service-connection/authorization';
	import type { AuthorizationResult } from '@utils/service-connection/types';

	function createAuthorization(onResult: (result: AuthorizationResult) => void) {
		return createServiceAuthorization(
			resolve('/api/donation-alerts/connect'),
			'donation-alerts-auth',
			onResult
		);
	}
</script>

<ServiceConnection
	name="DonationAlerts"
	color="#f59c07"
	getConnection={getDonationAlertsConnection}
	disconnect={disconnectDonationAlerts}
	{createAuthorization}
/>
