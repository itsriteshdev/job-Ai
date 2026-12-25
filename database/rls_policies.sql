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
-- 5. Future Phase 3+ Tables Reminder
-- ---------------------------------------------------------------------------
-- Every new tenant-owned table (jobs, job_matches, applications, etc.)
-- MUST include a non-null `tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`
-- column, an index starting with `tenant_id`, and a matching RLS policy.
