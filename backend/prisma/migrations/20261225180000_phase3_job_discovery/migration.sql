-- Phase 3 Migration: AI Job Discovery Engine
-- Non-destructive incremental migration on top of Phase 1 & Phase 2

-- CreateEnum
CREATE TYPE "RemoteType" AS ENUM ('ONSITE', 'HYBRID', 'REMOTE', 'UNSPECIFIED');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "JobSourceType" AS ENUM ('MANUAL', 'USER_URL', 'AUTHORIZED_API', 'RSS_FEED', 'EMAIL_ALERT', 'UNSUPPORTED');

-- CreateEnum
CREATE TYPE "JobSourceStatus" AS ENUM ('ACTIVE', 'PAUSED', 'NOT_CONFIGURED', 'UNSUPPORTED', 'ERROR');

-- CreateEnum
CREATE TYPE "SavedJobStatus" AS ENUM ('SAVED', 'SHORTLISTED', 'PREPARING', 'APPLIED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "AlertFrequency" AS ENUM ('INSTANT', 'DAILY', 'WEEKLY');

-- CreateEnum
CREATE TYPE "IngestionStatus" AS ENUM ('RUNNING', 'COMPLETED', 'PARTIAL', 'FAILED');

-- CreateTable
CREATE TABLE "jobs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "submitted_by_user_id" UUID,
    "title" VARCHAR(200) NOT NULL,
    "company_name" VARCHAR(160) NOT NULL,
    "company_website" VARCHAR(255),
    "company_logo_url" VARCHAR(512),
    "description" TEXT NOT NULL,
    "location" VARCHAR(160),
    "remote_type" "RemoteType" NOT NULL DEFAULT 'UNSPECIFIED',
    "employment_type" "EmploymentType",
    "experience_min" INTEGER,
    "experience_max" INTEGER,
    "salary_min" INTEGER,
    "salary_max" INTEGER,
    "salary_currency" VARCHAR(10),
    "required_skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "job_url" VARCHAR(1024),
    "canonical_url" VARCHAR(1024),
    "normalized_company" VARCHAR(160) NOT NULL,
    "normalized_title" VARCHAR(200) NOT NULL,
    "source_name" VARCHAR(80) NOT NULL,
    "source_job_id" VARCHAR(160),
    "posted_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "status" "JobStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_sources" (
    "id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "display_name" VARCHAR(120) NOT NULL,
    "source_type" "JobSourceType" NOT NULL,
    "status" "JobSourceStatus" NOT NULL DEFAULT 'NOT_CONFIGURED',
    "description" TEXT,
    "compliance_note" TEXT,
    "configuration" JSONB,
    "last_synced_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "job_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_jobs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "saved_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "status" "SavedJobStatus" NOT NULL DEFAULT 'SAVED',
    CONSTRAINT "saved_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_alerts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "alert_name" VARCHAR(120) NOT NULL,
    "keywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "locations" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "employment_types" "EmploymentType"[] DEFAULT ARRAY[]::"EmploymentType"[],
    "experience_level" VARCHAR(40),
    "remote_preference" "RemoteType",
    "frequency" "AlertFrequency" NOT NULL DEFAULT 'DAILY',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "job_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_ingestion_logs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "source_name" VARCHAR(80) NOT NULL,
    "status" "IngestionStatus" NOT NULL DEFAULT 'RUNNING',
    "jobs_found" INTEGER NOT NULL DEFAULT 0,
    "jobs_created" INTEGER NOT NULL DEFAULT 0,
    "duplicates_skipped" INTEGER NOT NULL DEFAULT 0,
    "error_message" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    CONSTRAINT "job_ingestion_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "job_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndexes
CREATE INDEX "jobs_tenant_id_status_created_at_idx" ON "jobs"("tenant_id", "status", "created_at" DESC);
CREATE INDEX "jobs_tenant_id_source_name_source_job_id_idx" ON "jobs"("tenant_id", "source_name", "source_job_id");
CREATE INDEX "jobs_tenant_id_canonical_url_idx" ON "jobs"("tenant_id", "canonical_url");
CREATE INDEX "jobs_tenant_id_normalized_company_normalized_title_idx" ON "jobs"("tenant_id", "normalized_company", "normalized_title");

CREATE UNIQUE INDEX "job_sources_name_key" ON "job_sources"("name");
CREATE INDEX "job_sources_status_idx" ON "job_sources"("status");

CREATE UNIQUE INDEX "saved_jobs_user_id_tenant_id_job_id_key" ON "saved_jobs"("user_id", "tenant_id", "job_id");
CREATE INDEX "saved_jobs_tenant_id_user_id_saved_at_idx" ON "saved_jobs"("tenant_id", "user_id", "saved_at" DESC);

CREATE INDEX "job_alerts_tenant_id_user_id_is_active_idx" ON "job_alerts"("tenant_id", "user_id", "is_active");

CREATE INDEX "job_ingestion_logs_tenant_id_started_at_idx" ON "job_ingestion_logs"("tenant_id", "started_at" DESC);
CREATE INDEX "job_ingestion_logs_source_name_started_at_idx" ON "job_ingestion_logs"("source_name", "started_at" DESC);

CREATE UNIQUE INDEX "job_notifications_user_id_tenant_id_job_id_key" ON "job_notifications"("user_id", "tenant_id", "job_id");
CREATE INDEX "job_notifications_tenant_id_user_id_is_read_created_at_idx" ON "job_notifications"("tenant_id", "user_id", "is_read", "created_at" DESC);

-- AddForeignKeys
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_submitted_by_user_id_fkey" FOREIGN KEY ("submitted_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "saved_jobs" ADD CONSTRAINT "saved_jobs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "saved_jobs" ADD CONSTRAINT "saved_jobs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "saved_jobs" ADD CONSTRAINT "saved_jobs_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "job_alerts" ADD CONSTRAINT "job_alerts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "job_alerts" ADD CONSTRAINT "job_alerts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "job_ingestion_logs" ADD CONSTRAINT "job_ingestion_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "job_notifications" ADD CONSTRAINT "job_notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "job_notifications" ADD CONSTRAINT "job_notifications_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "job_notifications" ADD CONSTRAINT "job_notifications_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
