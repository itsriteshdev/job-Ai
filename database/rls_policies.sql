-- JobPilot AI — PostgreSQL Row-Level Security (RLS) Policy Plan
--
-- Purpose:
--   Provides defense-in-depth multi-tenant isolation at the database layer.
--   Even if an application query accidentally omits a tenantId WHERE clause,
--   PostgreSQL enforces scoping using session variables set inside each transaction:
--
--     SELECT set_config('app.current_tenant_id', '<tenant-uuid>', true);
--     SELECT set_config('app.current_user_id',   '<user-uuid>',   true);
--
-- Prerequisites:
--   1. Apply Prisma migrations first (`npx prisma migrate deploy`).
--   2. Run this script with a privileged migration role.
--   3. Connect the runtime API with a dedicated non-superuser role (`jobpilot_app`)
--      so RLS policies are enforced (superusers bypass RLS by default).

-- ---------------------------------------------------------------------------
-- 1. Enable RLS on tenant-scoped and user-owned tables
-- ---------------------------------------------------------------------------
ALTER TABLE tenant_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE privacy_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE refresh_tokens ENABLE ROW LEVEL SECURITY;

-- Enforce RLS even for table owners if needed (optional hardened mode):
-- ALTER TABLE notifications FORCE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 2. Tenant-scoped policies
-- ---------------------------------------------------------------------------

-- Notifications: accessible only when row matches BOTH active tenant and user
DROP POLICY IF EXISTS notifications_tenant_user_isolation ON notifications;
CREATE POLICY notifications_tenant_user_isolation ON notifications
  USING (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );

-- Tenant members: visible only for the active workspace or the user's own membership rows
DROP POLICY IF EXISTS tenant_members_isolation ON tenant_members;
CREATE POLICY tenant_members_isolation ON tenant_members
  USING (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );

-- ---------------------------------------------------------------------------
-- 3. User-owned policies
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS user_profiles_self_isolation ON user_profiles;
CREATE POLICY user_profiles_self_isolation ON user_profiles
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);

DROP POLICY IF EXISTS notification_preferences_self_isolation ON notification_preferences;
CREATE POLICY notification_preferences_self_isolation ON notification_preferences
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);

DROP POLICY IF EXISTS privacy_settings_self_isolation ON privacy_settings;
CREATE POLICY privacy_settings_self_isolation ON privacy_settings
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);

DROP POLICY IF EXISTS refresh_tokens_self_isolation ON refresh_tokens;
CREATE POLICY refresh_tokens_self_isolation ON refresh_tokens
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);

-- ---------------------------------------------------------------------------
-- 4. Phase 2 Candidate Intelligence & Resume Tables
-- ---------------------------------------------------------------------------
ALTER TABLE candidate_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE educations ENABLE ROW LEVEL SECURITY;
ALTER TABLE candidate_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE experiences ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE certifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE resumes ENABLE ROW LEVEL SECURITY;
ALTER TABLE resume_extractions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS candidate_profiles_isolation ON candidate_profiles;
CREATE POLICY candidate_profiles_isolation ON candidate_profiles
  USING (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );

DROP POLICY IF EXISTS educations_isolation ON educations;
CREATE POLICY educations_isolation ON educations
  USING (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );

DROP POLICY IF EXISTS candidate_skills_isolation ON candidate_skills;
CREATE POLICY candidate_skills_isolation ON candidate_skills
  USING (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );

DROP POLICY IF EXISTS experiences_isolation ON experiences;
CREATE POLICY experiences_isolation ON experiences
  USING (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );

DROP POLICY IF EXISTS projects_isolation ON projects;
CREATE POLICY projects_isolation ON projects
  USING (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );

DROP POLICY IF EXISTS certifications_isolation ON certifications;
CREATE POLICY certifications_isolation ON certifications
  USING (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );

DROP POLICY IF EXISTS resumes_isolation ON resumes;
CREATE POLICY resumes_isolation ON resumes
  USING (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );

DROP POLICY IF EXISTS resume_extractions_isolation ON resume_extractions;
CREATE POLICY resume_extractions_isolation ON resume_extractions
  USING (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );

-- ---------------------------------------------------------------------------
-- 5. Phase 3 Job Discovery Engine Tables
-- ---------------------------------------------------------------------------
ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE saved_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_ingestion_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS jobs_tenant_isolation ON jobs;
CREATE POLICY jobs_tenant_isolation ON jobs
  FOR SELECT
  USING (
    is_global = true
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );

DROP POLICY IF EXISTS jobs_tenant_write ON jobs;
CREATE POLICY jobs_tenant_write ON jobs
  FOR ALL
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS saved_jobs_isolation ON saved_jobs;
CREATE POLICY saved_jobs_isolation ON saved_jobs
  USING (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );

DROP POLICY IF EXISTS job_alerts_isolation ON job_alerts;
CREATE POLICY job_alerts_isolation ON job_alerts
  USING (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );

DROP POLICY IF EXISTS job_ingestion_logs_isolation ON job_ingestion_logs;
CREATE POLICY job_ingestion_logs_isolation ON job_ingestion_logs
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS job_notifications_isolation ON job_notifications;
CREATE POLICY job_notifications_isolation ON job_notifications
  USING (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );

-- ---------------------------------------------------------------------------
-- 6. Phase 5 AI Skill Matching Engine Tables
-- ---------------------------------------------------------------------------
ALTER TABLE job_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_match_skills ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS job_matches_isolation ON job_matches;
CREATE POLICY job_matches_isolation ON job_matches
  USING (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );

DROP POLICY IF EXISTS job_match_skills_isolation ON job_match_skills;
CREATE POLICY job_match_skills_isolation ON job_match_skills
  USING (
    EXISTS (
      SELECT 1
      FROM job_matches jm
      WHERE jm.id = job_match_skills.match_id
        AND jm.tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
        AND jm.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM job_matches jm
      WHERE jm.id = job_match_skills.match_id
        AND jm.tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
        AND jm.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    )
  );

-- Note: `skill_taxonomy` is a global read-only reference catalog shared across tenants.

-- ---------------------------------------------------------------------------
-- 7. Phase 6 AI Resume Generator Tables
-- ---------------------------------------------------------------------------
ALTER TABLE generated_resumes ENABLE ROW LEVEL SECURITY;
ALTER TABLE resume_generation_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE resume_exports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS generated_resumes_isolation ON generated_resumes;
CREATE POLICY generated_resumes_isolation ON generated_resumes
  USING (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );

DROP POLICY IF EXISTS resume_generation_history_isolation ON resume_generation_history;
CREATE POLICY resume_generation_history_isolation ON resume_generation_history
  USING (
    EXISTS (
      SELECT 1
      FROM generated_resumes gr
      WHERE gr.id = resume_generation_history.generated_resume_id
        AND gr.tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
        AND gr.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM generated_resumes gr
      WHERE gr.id = resume_generation_history.generated_resume_id
        AND gr.tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
        AND gr.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    )
  );

DROP POLICY IF EXISTS resume_exports_isolation ON resume_exports;
CREATE POLICY resume_exports_isolation ON resume_exports
  USING (
    EXISTS (
      SELECT 1
      FROM generated_resumes gr
      WHERE gr.id = resume_exports.generated_resume_id
        AND gr.tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
        AND gr.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM generated_resumes gr
      WHERE gr.id = resume_exports.generated_resume_id
        AND gr.tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
        AND gr.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    )
  );

-- Note: `resume_templates` is a global read-only template catalog shared across tenants.

-- ---------------------------------------------------------------------------
-- 8. Phase 7 AI Observability & Evaluation Tables
-- ---------------------------------------------------------------------------
ALTER TABLE ai_workflow_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_usage_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_evaluation_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_evaluation_results ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ai_workflow_executions_isolation ON ai_workflow_executions;
CREATE POLICY ai_workflow_executions_isolation ON ai_workflow_executions
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS ai_usage_metrics_isolation ON ai_usage_metrics;
CREATE POLICY ai_usage_metrics_isolation ON ai_usage_metrics
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS ai_evaluation_runs_isolation ON ai_evaluation_runs;
CREATE POLICY ai_evaluation_runs_isolation ON ai_evaluation_runs
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS ai_evaluation_results_isolation ON ai_evaluation_results;
CREATE POLICY ai_evaluation_results_isolation ON ai_evaluation_results
  USING (
    EXISTS (
      SELECT 1
      FROM ai_evaluation_runs r
      WHERE r.id = ai_evaluation_results.run_id
        AND r.tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM ai_evaluation_runs r
      WHERE r.id = ai_evaluation_results.run_id
        AND r.tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    )
  );
