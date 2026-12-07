import { z } from 'zod';

export const donationSchema = z.object({
	id: z.number().int().nonnegative(),
	username: z.string(),
	message: z.string().nullable(),
	amount: z.union([z.number(), z.string()]),
	currency: z.string(),
	created_at: z.string()
});

export const donationsPageSchema = z.object({
	data: z.array(donationSchema),
	meta: z.object({ current_page: z.number().int(), last_page: z.number().int() })
});

export const subscriptionSchema = z.object({
	channels: z.array(z.object({ channel: z.string(), token: z.string() }))
});

export type Donation = z.infer<typeof donationSchema>;
