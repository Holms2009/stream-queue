CREATE TABLE "twitch_accounts" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "twitch_accounts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"userId" integer NOT NULL,
	"accountId" text NOT NULL,
	"accountName" text NOT NULL,
	"accessToken" text NOT NULL,
	"refreshToken" text NOT NULL,
	"expiresAt" timestamp with time zone NOT NULL,
	"accessRevoked" boolean DEFAULT false NOT NULL,
	CONSTRAINT "twitch_accounts_userId_unique" UNIQUE("userId")
);
--> statement-breakpoint
ALTER TABLE "twitch_accounts" ADD CONSTRAINT "twitch_accounts_userId_users_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;