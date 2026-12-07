CREATE TABLE "donation_alerts_donations" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "donation_alerts_donations_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"userId" integer NOT NULL,
	"donationId" text NOT NULL,
	"username" text NOT NULL,
	"message" text NOT NULL,
	"amount" numeric NOT NULL,
	"currency" text NOT NULL,
	"createdAt" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "donation_alerts_accounts" ADD COLUMN "lastDonationId" text;--> statement-breakpoint
ALTER TABLE "donation_alerts_donations" ADD CONSTRAINT "donation_alerts_donations_userId_users_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "donation_alerts_donations_user_id_donation_id_idx" ON "donation_alerts_donations" USING btree ("userId","donationId");