ALTER TABLE "social_posts" ADD COLUMN "image_url" text;--> statement-breakpoint
-- The next refresh copies the whole month again, so posts already here get their picture.
UPDATE "settings" SET "value" = "value" - 'lastFullAt' WHERE "key" = 'social.blotato';
