-- Phase 6 Migration: AI Resume Generator
-- Non-destructive incremental migration on top of Phases 1-5

-- CreateEnum
CREATE TYPE "GeneratedResumeStatus" AS ENUM ('DRAFT', 'GENERATED', 'EXPORTED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "resume_templates" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" TEXT NOT NULL,
    "template_key" VARCHAR(60) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "resume_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "generated_resumes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "candidate_profile_id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "match_id" UUID,
    "title" VARCHAR(180) NOT NULL,
    "template_id" UUID NOT NULL,
    "status" "GeneratedResumeStatus" NOT NULL DEFAULT 'GENERATED',
    "content" JSONB NOT NULL,
    "ats_report" JSONB NOT NULL,
    "validation_warnings" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "current_version" INTEGER NOT NULL DEFAULT 1,
    "generation_model" VARCHAR(100),
    "prompt_tokens" INTEGER,
    "completion_tokens" INTEGER,
    "total_tokens" INTEGER,
    "processing_ms" INTEGER,
    "langsmith_run_id" VARCHAR(120),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "generated_resumes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resume_generation_history" (
    "id" UUID NOT NULL,
    "generated_resume_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "generation_model" VARCHAR(100),
    "note" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "resume_generation_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resume_exports" (
    "id" UUID NOT NULL,
    "generated_resume_id" UUID NOT NULL,
    "storage_provider" "StorageProvider" NOT NULL DEFAULT 'LOCAL_PRIVATE',
    "file_path" VARCHAR(512) NOT NULL,
    "file_format" VARCHAR(16) NOT NULL DEFAULT 'PDF',
    "file_size" INTEGER NOT NULL,
    "checksum_sha256" VARCHAR(64),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "resume_exports_pkey" PRIMARY KEY ("id")
);

-- CreateIndexes
CREATE UNIQUE INDEX "resume_templates_template_key_key" ON "resume_templates"("template_key");
CREATE INDEX "resume_templates_is_active_idx" ON "resume_templates"("is_active");

CREATE INDEX "generated_resumes_tenant_id_user_id_updated_at_idx" ON "generated_resumes"("tenant_id", "user_id", "updated_at" DESC);
CREATE INDEX "generated_resumes_job_id_idx" ON "generated_resumes"("job_id");
CREATE INDEX "generated_resumes_match_id_idx" ON "generated_resumes"("match_id");
CREATE INDEX "generated_resumes_template_id_idx" ON "generated_resumes"("template_id");

CREATE UNIQUE INDEX "resume_generation_history_generated_resume_id_version_numbe_key" ON "resume_generation_history"("generated_resume_id", "version_number");
CREATE INDEX "resume_generation_history_generated_resume_id_version_numbe_idx" ON "resume_generation_history"("generated_resume_id", "version_number" DESC);

CREATE INDEX "resume_exports_generated_resume_id_created_at_idx" ON "resume_exports"("generated_resume_id", "created_at" DESC);

-- AddForeignKeys
ALTER TABLE "generated_resumes" ADD CONSTRAINT "generated_resumes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "generated_resumes" ADD CONSTRAINT "generated_resumes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "generated_resumes" ADD CONSTRAINT "generated_resumes_candidate_profile_id_fkey" FOREIGN KEY ("candidate_profile_id") REFERENCES "candidate_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "generated_resumes" ADD CONSTRAINT "generated_resumes_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "generated_resumes" ADD CONSTRAINT "generated_resumes_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "job_matches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "generated_resumes" ADD CONSTRAINT "generated_resumes_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "resume_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "resume_generation_history" ADD CONSTRAINT "resume_generation_history_generated_resume_id_fkey" FOREIGN KEY ("generated_resume_id") REFERENCES "generated_resumes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "resume_exports" ADD CONSTRAINT "resume_exports_generated_resume_id_fkey" FOREIGN KEY ("generated_resume_id") REFERENCES "generated_resumes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Seed default built-in ATS-friendly templates (idempotent)
INSERT INTO "resume_templates" ("id", "name", "description", "template_key", "is_active", "created_at", "updated_at")
VALUES
  ('10000000-0000-4000-8000-000000000001', 'ATS Classic', 'Single-column layout with simple typography and standard section headings. Best default option for ATS compatibility.', 'ats-classic', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000002', 'Modern Professional', 'Clean typography, balanced spacing, and subtle navy/indigo hierarchy designed for modern hiring teams.', 'modern-professional', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000003', 'Minimal', 'Compact black-and-white layout with crisp dividers and maximum readability.', 'minimal', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('10000000-0000-4000-8000-000000000004', 'Developer Resume', 'Engineered for software roles with prominent categorized technical skills, GitHub/portfolio links, and clean project presentation.', 'developer', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("template_key") DO NOTHING;
