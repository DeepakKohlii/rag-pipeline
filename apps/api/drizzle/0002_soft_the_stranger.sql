ALTER TABLE "document_versions" ADD COLUMN "empty_pages" integer[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "document_versions" ADD COLUMN "summary" text;