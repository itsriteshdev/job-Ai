-- Phase 7 Migration: LangSmith Integration, AI Observability & Evaluation
-- Non-destructive incremental migration on top of Phases 1-6

-- CreateEnum
CREATE TYPE "AIWorkflowType" AS ENUM ('RESUME_EXTRACTION', 'JOB_ANALYSIS', 'SKILL_MATCHING', 'RESUME_GENERATION');

-- CreateEnum
CREATE TYPE "AIExecutionStatus" AS ENUM ('SUCCESS', 'FAILED', 'VALIDATION_FAILED', 'TIMEOUT', 'RATE_LIMITED', 'OCR_REQUIRED');

-- CreateEnum
CREATE TYPE "AIEvaluationRunStatus" AS ENUM ('RUNNING', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "ai_workflow_executions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "user_hash" VARCHAR(32) NOT NULL,
    "workflow_type" "AIWorkflowType" NOT NULL,
    "workflow_name" VARCHAR(100) NOT NULL,
    "workflow_version" VARCHAR(32) NOT NULL DEFAULT '1.0.0',
    "status" "AIExecutionStatus" NOT NULL,
    "provider" VARCHAR(40) NOT NULL DEFAULT 'google-gemini',
    "model_name" VARCHAR(100) NOT NULL,
    "environment" VARCHAR(32) NOT NULL,
    "duration_ms" INTEGER NOT NULL,
    "prompt_tokens" INTEGER,
    "completion_tokens" INTEGER,
    "total_tokens" INTEGER,
    "error_category" VARCHAR(64),
    "error_message" VARCHAR(500),
    "langsmith_run_id" VARCHAR(120),
    "langsmith_trace_url" VARCHAR(512),
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ai_workflow_executions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_usage_metrics" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "date_bucket" VARCHAR(10) NOT NULL,
    "workflow_type" "AIWorkflowType" NOT NULL,
    "model_name" VARCHAR(100) NOT NULL,
    "environment" VARCHAR(32) NOT NULL,
    "total_requests" INTEGER NOT NULL DEFAULT 0,
    "success_count" INTEGER NOT NULL DEFAULT 0,
    "failure_count" INTEGER NOT NULL DEFAULT 0,
    "total_duration_ms" INTEGER NOT NULL DEFAULT 0,
    "token_reported_count" INTEGER NOT NULL DEFAULT 0,
    "total_prompt_tokens" INTEGER NOT NULL DEFAULT 0,
    "total_completion_tokens" INTEGER NOT NULL DEFAULT 0,
    "total_tokens" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ai_usage_metrics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_evaluation_runs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "triggered_by_user_id" UUID NOT NULL,
    "dataset_name" VARCHAR(120) NOT NULL,
    "workflow_type" "AIWorkflowType" NOT NULL,
    "status" "AIEvaluationRunStatus" NOT NULL DEFAULT 'RUNNING',
    "total_cases" INTEGER NOT NULL DEFAULT 0,
    "passed_cases" INTEGER NOT NULL DEFAULT 0,
    "failed_cases" INTEGER NOT NULL DEFAULT 0,
    "evaluation_score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "metric_label" VARCHAR(120) NOT NULL DEFAULT 'Synthetic Rubric Pass Rate',
    "langsmith_project" VARCHAR(120),
    "langsmith_run_id" VARCHAR(120),
    "environment" VARCHAR(32) NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    CONSTRAINT "ai_evaluation_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_evaluation_results" (
    "id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "case_key" VARCHAR(80) NOT NULL,
    "case_name" VARCHAR(160) NOT NULL,
    "passed" BOOLEAN NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "checks" JSONB NOT NULL,
    "failure_details" TEXT,
    "duration_ms" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ai_evaluation_results_pkey" PRIMARY KEY ("id")
);

-- CreateIndexes
CREATE INDEX "ai_workflow_executions_tenant_id_created_at_idx" ON "ai_workflow_executions"("tenant_id", "created_at" DESC);
CREATE INDEX "ai_workflow_executions_tenant_id_workflow_type_status_idx" ON "ai_workflow_executions"("tenant_id", "workflow_type", "status");
CREATE INDEX "ai_workflow_executions_user_id_created_at_idx" ON "ai_workflow_executions"("user_id", "created_at" DESC);
CREATE INDEX "ai_workflow_executions_environment_created_at_idx" ON "ai_workflow_executions"("environment", "created_at" DESC);

CREATE UNIQUE INDEX "ai_usage_metrics_tenant_id_date_bucket_workflow_type_model__key" ON "ai_usage_metrics"("tenant_id", "date_bucket", "workflow_type", "model_name", "environment");
CREATE INDEX "ai_usage_metrics_tenant_id_date_bucket_idx" ON "ai_usage_metrics"("tenant_id", "date_bucket" DESC);

CREATE INDEX "ai_evaluation_runs_tenant_id_started_at_idx" ON "ai_evaluation_runs"("tenant_id", "started_at" DESC);
CREATE INDEX "ai_evaluation_runs_workflow_type_started_at_idx" ON "ai_evaluation_runs"("workflow_type", "started_at" DESC);

CREATE INDEX "ai_evaluation_results_run_id_idx" ON "ai_evaluation_results"("run_id");

-- AddForeignKeys
ALTER TABLE "ai_workflow_executions" ADD CONSTRAINT "ai_workflow_executions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ai_workflow_executions" ADD CONSTRAINT "ai_workflow_executions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ai_usage_metrics" ADD CONSTRAINT "ai_usage_metrics_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ai_evaluation_runs" ADD CONSTRAINT "ai_evaluation_runs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ai_evaluation_runs" ADD CONSTRAINT "ai_evaluation_runs_triggered_by_user_id_fkey" FOREIGN KEY ("triggered_by_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ai_evaluation_results" ADD CONSTRAINT "ai_evaluation_results_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "ai_evaluation_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
