ALTER TABLE "queues" ADD COLUMN "title" text DEFAULT 'Очередь' NOT NULL;--> statement-breakpoint
ALTER TABLE "queues" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "queues" ADD COLUMN "publicId" uuid;--> statement-breakpoint
ALTER TABLE "queues" ADD CONSTRAINT "queues_publicId_unique" UNIQUE("publicId");