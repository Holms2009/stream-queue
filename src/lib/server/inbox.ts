import { db } from '@db';
import {
	getDonationAlertsDonation,
	updateDonationAlertsDonation
} from '@db/actions/donation-alerts';
import { getQueue } from '@db/actions/queue';
import { getLastRequestPosition, insertRequest } from '@db/actions/request';
import { publishEvent } from '@server/services/events';
import { getMessageLinks, type MessageRequestLink } from '@utils/inbox';
import { createRequestSchema } from '@utils/request/validation';

export async function createRequestsFromDonation(
	userId: number,
	queueId: number,
	donationId: number,
	useVideoTitles: boolean,
	links: MessageRequestLink[]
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

	const requests = links.map(({ url, title, isUrgent }) =>
		createRequestSchema.parse({
			title: useVideoTitles ? (title ?? url) : url,
			url,
			viewerName: donation.username,
			isUrgent
		})
	);

	const created = await db.transaction(async (transaction) => {
		const queue = await getQueue(userId, queueId, transaction, true);
		if (!queue) return false;

		const claimed = await updateDonationAlertsDonation(
			userId,
			donationId,
			{ isDeleted: true },
			transaction
		);
		if (!claimed) return false;

		let ordinaryPosition =
			(await getLastRequestPosition(queue.id, 'waiting', transaction, false)) ?? 0;
		let urgentPosition =
			(await getLastRequestPosition(queue.id, 'waiting', transaction, true)) ?? 0;
		for (const request of requests) {
			const position = request.isUrgent ? ++urgentPosition : ++ordinaryPosition;
			await insertRequest(
				{ ...request, queueId: queue.id, status: 'waiting', position },
				transaction
			);
		}
		return true;
	});

	if (created) publishEvent(`queue:${queueId}`, 'queue:updated', null);

	return created;
}
