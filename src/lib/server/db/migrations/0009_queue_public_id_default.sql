ALTER TABLE "queues" ALTER COLUMN "title" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "queues" ALTER COLUMN "title" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "queues" ALTER COLUMN "publicId" SET DEFAULT gen_random_uuid();--> statement-breakpoint
UPDATE "queues" SET "publicId" = gen_random_uuid() WHERE "publicId" IS NULL;--> statement-breakpoint
ALTER TABLE "queues" ALTER COLUMN "publicId" SET NOT NULL;