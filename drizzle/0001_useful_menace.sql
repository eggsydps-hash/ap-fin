ALTER TABLE "jobs" DROP CONSTRAINT "jobs_code_unique";--> statement-breakpoint
CREATE INDEX "jobs_code_idx" ON "jobs" USING btree ("code");