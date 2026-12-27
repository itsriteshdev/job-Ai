-- Phase 4 Migration: AI Job Description Analyzer
-- Non-destructive incremental migration on top of Phase 1, Phase 2 & Phase 3

-- CreateEnum
CREATE TYPE "JobAnalysisStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "JobSkillCategory" AS ENUM (
  'PROGRAMMING_LANGUAGE',
  'FRAMEWORK',
  'LIBRARY',
  'DATABASE',
  'CLOUD',
  'DEVELOPER_TOOL',
  'TECHNOLOGY',
  'TESTING_TOOL',
  'OTHER_TECHNICAL',
  'SOFT_SKILL'
);

-- CreateEnum
CREATE TYPE "SkillRequirementType" AS ENUM ('MANDATORY', 'PREFERRED');

-- CreateEnum
CREATE TYPE "SkillImportance" AS ENUM ('HIGH', 'MEDIUM', 'LOW');

-- CreateEnum
CREATE TYPE "JobRequirementType" AS ENUM (
  'EDUCATION',
  'EXPERIENCE',
  'RESPONSIBILITY',
  'QUALIFICATION',
  'PREFERRED_QUALIFICATION',
  'CERTIFICATION',
  'BENEFIT',
  'ADDITIONAL'
);

-- CreateTable
CREATE TABLE "job_analyses" (
    "id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "status" "JobAnalysisStatus" NOT NULL DEFAULT 'PENDING',
    "model_name" VARCHAR(100) NOT NULL,
    "description_hash" VARCHAR(64) NOT NULL,
    "job_category" VARCHAR(120),
    "department" VARCHAR(120),
    "employment_type" "EmploymentType",
    "remote_type" "RemoteType",
    "experience_min" INTEGER,
    "experience_max" INTEGER,
    "fresher_eligible" BOOLEAN,
    "minimum_education" VARCHAR(160),
    "summary" TEXT,
    "responsibilities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "qualifications" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "preferred_qualifications" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "additional_requirements" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "salary_min" INTEGER,
    "salary_max" INTEGER,
    "salary_currency" VARCHAR(10),
    "application_deadline" TIMESTAMP(3),
    "raw_structured_output" JSONB,
    "prompt_tokens" INTEGER,
    "completion_tokens" INTEGER,
    "total_tokens" INTEGER,
    "processing_ms" INTEGER,
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "langsmith_run_id" VARCHAR(120),
    "error_message" TEXT,
    "analyzed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "job_analyses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_skill_requirements" (
    "id" UUID NOT NULL,
    "analysis_id" UUID NOT NULL,
    "skill_name" VARCHAR(120) NOT NULL,
    "normalized_skill_name" VARCHAR(120) NOT NULL,
    "category" "JobSkillCategory" NOT NULL DEFAULT 'OTHER_TECHNICAL',
    "requirement_type" "SkillRequirementType" NOT NULL DEFAULT 'PREFERRED',
    "importance" "SkillImportance" NOT NULL DEFAULT 'MEDIUM',
    "evidence" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "job_skill_requirements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_requirements" (
    "id" UUID NOT NULL,
    "analysis_id" UUID NOT NULL,
    "requirement_type" "JobRequirementType" NOT NULL,
    "description" TEXT NOT NULL,
    "is_mandatory" BOOLEAN NOT NULL DEFAULT false,
    "evidence" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "job_requirements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_analysis_history" (
    "id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "analysis_id" UUID NOT NULL,
    "description_hash" VARCHAR(64) NOT NULL,
    "status" "JobAnalysisStatus" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "job_analysis_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndexes
CREATE UNIQUE INDEX "job_analyses_job_id_description_hash_key" ON "job_analyses"("job_id", "description_hash");
CREATE INDEX "job_analyses_job_id_status_analyzed_at_idx" ON "job_analyses"("job_id", "status", "analyzed_at" DESC);
CREATE INDEX "job_analyses_description_hash_idx" ON "job_analyses"("description_hash");

CREATE UNIQUE INDEX "job_skill_requirements_analysis_id_normalized_skill_name_ca_key" ON "job_skill_requirements"("analysis_id", "normalized_skill_name", "category");
CREATE INDEX "job_skill_requirements_analysis_id_category_idx" ON "job_skill_requirements"("analysis_id", "category");
CREATE INDEX "job_skill_requirements_normalized_skill_name_idx" ON "job_skill_requirements"("normalized_skill_name");

CREATE INDEX "job_requirements_analysis_id_requirement_type_idx" ON "job_requirements"("analysis_id", "requirement_type");

CREATE INDEX "job_analysis_history_job_id_created_at_idx" ON "job_analysis_history"("job_id", "created_at" DESC);
CREATE INDEX "job_analysis_history_analysis_id_idx" ON "job_analysis_history"("analysis_id");

-- AddForeignKeys
ALTER TABLE "job_analyses" ADD CONSTRAINT "job_analyses_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "job_skill_requirements" ADD CONSTRAINT "job_skill_requirements_analysis_id_fkey" FOREIGN KEY ("analysis_id") REFERENCES "job_analyses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "job_requirements" ADD CONSTRAINT "job_requirements_analysis_id_fkey" FOREIGN KEY ("analysis_id") REFERENCES "job_analyses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "job_analysis_history" ADD CONSTRAINT "job_analysis_history_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "job_analysis_history" ADD CONSTRAINT "job_analysis_history_analysis_id_fkey" FOREIGN KEY ("analysis_id") REFERENCES "job_analyses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
