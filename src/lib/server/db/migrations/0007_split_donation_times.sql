ALTER TABLE "donation_alerts_donations" RENAME COLUMN "createdAt" TO "donationTime";--> statement-breakpoint
ALTER TABLE "donation_alerts_donations" ADD COLUMN "createdAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "donation_alerts_donations" ALTER COLUMN "createdAt" SET DEFAULT now();
