-- Phase 5 Migration: AI Skill Matching Engine
-- Non-destructive incremental migration on top of Phases 1-4

-- CreateEnum
CREATE TYPE "MatchSkillStatus" AS ENUM ('MATCHED', 'PARTIAL', 'MISSING');

-- CreateEnum
CREATE TYPE "MatchMethod" AS ENUM ('EXACT', 'SYNONYM', 'TAXONOMY_RELATED', 'EMBEDDING_SEMANTIC', 'PROJECT_EVIDENCE', 'UNMATCHED');

-- CreateEnum
CREATE TYPE "ConfidenceLevel" AS ENUM ('HIGH', 'MEDIUM', 'LOW');

-- CreateTable
CREATE TABLE "skill_taxonomy" (
    "id" UUID NOT NULL,
    "canonical_name" VARCHAR(120) NOT NULL,
    "display_name" VARCHAR(120) NOT NULL,
    "category" "JobSkillCategory" NOT NULL DEFAULT 'OTHER_TECHNICAL',
    "synonyms" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "related_skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "never_confuse_with" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "skill_taxonomy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_matches" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "analysis_id" UUID NOT NULL,
    "overall_score" DOUBLE PRECISION NOT NULL,
    "mandatory_skills_score" DOUBLE PRECISION NOT NULL,
    "preferred_skills_score" DOUBLE PRECISION NOT NULL,
    "soft_skills_score" DOUBLE PRECISION NOT NULL,
    "experience_score" DOUBLE PRECISION NOT NULL,
    "education_score" DOUBLE PRECISION NOT NULL,
    "project_relevance_score" DOUBLE PRECISION NOT NULL,
    "certification_bonus" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "data_coverage_percent" DOUBLE PRECISION NOT NULL,
    "confidence_level" "ConfidenceLevel" NOT NULL DEFAULT 'MEDIUM',
    "strengths" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "recommendations" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "explanation" TEXT NOT NULL,
    "score_breakdown" JSONB NOT NULL,
    "used_embeddings" BOOLEAN NOT NULL DEFAULT false,
    "matched_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "job_matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_match_skills" (
    "id" UUID NOT NULL,
    "match_id" UUID NOT NULL,
    "job_skill_name" VARCHAR(120) NOT NULL,
    "normalized_job_skill" VARCHAR(120) NOT NULL,
    "category" "JobSkillCategory" NOT NULL DEFAULT 'OTHER_TECHNICAL',
    "requirement_type" "SkillRequirementType" NOT NULL DEFAULT 'PREFERRED',
    "importance" "SkillImportance" NOT NULL DEFAULT 'MEDIUM',
    "status" "MatchSkillStatus" NOT NULL,
    "match_method" "MatchMethod" NOT NULL,
    "candidate_skill_name" VARCHAR(120),
    "normalization_confidence" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "similarity_score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "evidence" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "job_match_skills_pkey" PRIMARY KEY ("id")
);

-- CreateIndexes
CREATE UNIQUE INDEX "skill_taxonomy_canonical_name_key" ON "skill_taxonomy"("canonical_name");
CREATE INDEX "skill_taxonomy_category_idx" ON "skill_taxonomy"("category");

CREATE UNIQUE INDEX "job_matches_user_id_tenant_id_job_id_key" ON "job_matches"("user_id", "tenant_id", "job_id");
CREATE INDEX "job_matches_tenant_id_user_id_overall_score_idx" ON "job_matches"("tenant_id", "user_id", "overall_score" DESC);
CREATE INDEX "job_matches_job_id_idx" ON "job_matches"("job_id");
CREATE INDEX "job_matches_analysis_id_idx" ON "job_matches"("analysis_id");

CREATE INDEX "job_match_skills_match_id_status_idx" ON "job_match_skills"("match_id", "status");
CREATE INDEX "job_match_skills_normalized_job_skill_idx" ON "job_match_skills"("normalized_job_skill");

-- AddForeignKeys
ALTER TABLE "job_matches" ADD CONSTRAINT "job_matches_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "job_matches" ADD CONSTRAINT "job_matches_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "job_matches" ADD CONSTRAINT "job_matches_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "job_matches" ADD CONSTRAINT "job_matches_analysis_id_fkey" FOREIGN KEY ("analysis_id") REFERENCES "job_analyses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "job_match_skills" ADD CONSTRAINT "job_match_skills_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "job_matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
