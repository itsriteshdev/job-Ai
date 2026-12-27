-- Phase 8 Migration: Greenhouse Job Board API Integration
-- Non-destructive incremental migration on top of Phases 1-7

-- AlterTable: jobs (allow globally shared external Greenhouse listings)
ALTER TABLE "jobs" ADD COLUMN "is_global" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable: job_ingestion_logs (track updated jobs on sync)
ALTER TABLE "job_ingestion_logs" ADD COLUMN "jobs_updated" INTEGER NOT NULL DEFAULT 0;

-- CreateTable: greenhouse_boards
CREATE TABLE "greenhouse_boards" (
    "id" UUID NOT NULL,
    "company_name" VARCHAR(160) NOT NULL,
    "board_token" VARCHAR(120) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_fetched_at" TIMESTAMP(3),
    "last_synced_at" TIMESTAMP(3),
    "last_status" "IngestionStatus",
    "last_error" TEXT,
    "active_job_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "greenhouse_boards_pkey" PRIMARY KEY ("id")
);

-- CreateTable: external_job_metadata
CREATE TABLE "external_job_metadata" (
    "id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "provider" VARCHAR(40) NOT NULL,
    "external_job_id" VARCHAR(160) NOT NULL,
    "board_token" VARCHAR(120),
    "company_name" VARCHAR(160) NOT NULL,
    "department" VARCHAR(160),
    "office" VARCHAR(160),
    "application_url" VARCHAR(1024),
    "external_updated_at" TIMESTAMP(3),
    "content_hash" VARCHAR(64) NOT NULL,
    "last_synced_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "external_job_metadata_pkey" PRIMARY KEY ("id")
);

-- CreateIndexes
CREATE INDEX "jobs_is_global_status_created_at_idx" ON "jobs"("is_global", "status", "created_at" DESC);

CREATE UNIQUE INDEX "greenhouse_boards_board_token_key" ON "greenhouse_boards"("board_token");
CREATE INDEX "greenhouse_boards_is_active_idx" ON "greenhouse_boards"("is_active");

CREATE UNIQUE INDEX "external_job_metadata_job_id_key" ON "external_job_metadata"("job_id");
CREATE UNIQUE INDEX "external_job_metadata_provider_external_job_id_key" ON "external_job_metadata"("provider", "external_job_id");
CREATE INDEX "external_job_metadata_provider_board_token_idx" ON "external_job_metadata"("provider", "board_token");
CREATE INDEX "external_job_metadata_department_idx" ON "external_job_metadata"("department");

-- AddForeignKeys
ALTER TABLE "external_job_metadata" ADD CONSTRAINT "external_job_metadata_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
