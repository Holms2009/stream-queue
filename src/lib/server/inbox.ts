import { db } from '@db';
import {
	getDonationAlertsDonation,
	updateDonationAlertsDonation
} from '@db/actions/donation-alerts';
import { getQueue } from '@db/actions/queue';
import { getLastRequestPosition, insertRequest } from '@db/actions/request';
import { getMessageLinks, type MessageLink } from '@utils/inbox';
import { createRequestSchema } from '@utils/request/validation';

export async function createRequestsFromDonation(
	userId: number,
	queueId: number,
	donationId: number,
	useVideoTitles: boolean,
	links: MessageLink[]
) {
	const donation = await getDonationAlertsDonation(userId, donationId);
	if (!donation) return false;

	const donationLinks = getMessageLinks(donation.message);
	if (
		!links.length ||
		donationLinks.length !== links.length ||
		donationLinks.some((url, index) => url !== links[index].url)
	) {
		return false;
	}

	const requests = links.map(({ url, title }) =>
		createRequestSchema.parse({
			title: useVideoTitles ? (title ?? url) : url,
			url,
			viewerName: donation.username
		})
	);

	return db.transaction(async (transaction) => {
		const queue = await getQueue(userId, queueId, transaction, true);
		if (!queue) return false;

		const claimed = await updateDonationAlertsDonation(
			userId,
			donationId,
			{ isDeleted: true },
			transaction
		);
		if (!claimed) return false;

		let position = (await getLastRequestPosition(queue.id, 'waiting', transaction, false)) ?? 0;
		for (const request of requests) {
			await insertRequest(
				{ ...request, queueId: queue.id, status: 'waiting', position: ++position },
				transaction
			);
		}
		return true;
	});
}
