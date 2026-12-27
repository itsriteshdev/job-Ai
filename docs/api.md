# JobPilot AI — REST API Documentation (v1)

Base URL: `http://localhost:4000/api/v1`

All responses follow a consistent JSON envelope:

### Success Response
```json
{
  "success": true,
  "data": {}
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable description",
    "details": [{ "field": "email", "message": "Invalid email" }],
    "requestId": "uuid"
  }
}
```

## Authentication & CSRF Rules

- **Access token**: Short-lived JWT (`15m` default) passed via `Authorization: Bearer <accessToken>`. Held **in memory** by the frontend.
- **Refresh token**: Opaque 48-byte random token stored as SHA-256 hash in PostgreSQL and delivered via `HttpOnly`, `SameSite=Lax`, `Secure` (production) cookie (`jp_refresh_token`, path `/api/v1/auth`).
- **Rotation & reuse detection**: Calling `/auth/refresh` revokes the previous token and issues a new one in the same `familyId`. Replaying a revoked token revokes the entire token family.
- **CSRF protection**: Double-submit cookie (`jp_csrf_token`) paired with `X-CSRF-Token` request header on cookie-authenticated endpoints (`/auth/refresh`, `/auth/logout`), plus `Origin` validation against `CORS_ALLOWED_ORIGINS`.
- **Tenant scoping**: Optional `X-Tenant-Id` header is accepted **only** after verifying active membership in `tenant_members`. Non-members receive `403 TENANT_ACCESS_DENIED`.

---

## Health

### `GET /health`
Returns service health and current phase metadata.

---

## Auth Endpoints (`/api/v1/auth`)

| Method | Path | Auth | CSRF | Rate Limited | Description |
|--------|------|------|------|--------------|-------------|
| GET | `/auth/csrf` | Public | No | No | Issues a fresh `jp_csrf_token` cookie and JSON value. |
| POST | `/auth/register` | Public | No | Yes | Creates user, personal workspace, `OWNER` membership, empty profile, notification & privacy defaults. |
| POST | `/auth/login` | Public | No | Yes | Verifies bcrypt password hash; supports `rememberMe` (30d cookie). |
| POST | `/auth/refresh` | Cookie | Yes | No | Rotates refresh token and returns a new access token. |
| POST | `/auth/logout` | Cookie | Yes | No | Revokes current refresh token and clears cookies. |
| GET | `/auth/me` | Bearer | No | No | Returns authenticated user, active tenant, and workspace list. |
| POST | `/auth/forgot-password` | Public | No | Yes | Generates hashed single-use reset token (generic response prevents enumeration; email delivery in Phase 2+). |
| POST | `/auth/reset-password` | Public | No | Yes | Consumes reset token, updates password, revokes all active refresh tokens. |

---

## Profile Endpoints (`/api/v1/profile`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/profile` | Bearer | Returns user profile and computed completion breakdown. |
| PUT | `/profile` | Bearer | Updates `name`, `headline`, `phone`, `location`, and `bio`. |

---

## Settings Endpoints (`/api/v1/settings`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/settings/notifications` | Bearer | Returns notification channel and alert category preferences. |
| PUT | `/settings/notifications` | Bearer | Updates notification preferences. |
| GET | `/settings/privacy` | Bearer | Returns profile visibility and analytics settings. |
| PUT | `/settings/privacy` | Bearer | Updates privacy settings. |
| PUT | `/settings/password` | Bearer | Changes password after verifying current password and revokes active refresh tokens. |
| DELETE | `/settings/account` | Bearer | Permanently deletes user and owned personal workspace after password + `"DELETE"` confirmation. |

---

## Tenants Endpoints (`/api/v1/tenants`)

| Method | Path | Auth | Role | Description |
|--------|------|------|------|-------------|
| GET | `/tenants/current` | Bearer | Any member | Returns active workspace details and member count. |
| PUT | `/tenants/current` | Bearer | `OWNER`, `ADMIN` | Updates active workspace name. |
| GET | `/tenants/members` | Bearer | Any member | Lists members of the active workspace (scoped by `tenantId`). |

---

## Dashboard Endpoints (`/api/v1/dashboard`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/dashboard/overview` | Bearer | Returns real welcome greeting, workspace info, profile completion, recent notifications, and Phase 1 zero-count metrics (no fabricated job data). |

---

## Notifications Endpoints (`/api/v1/notifications`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/notifications?limit=20` | Bearer | Lists tenant- and user-scoped notifications with unread count. |

---

## Phase 2: Candidate Intelligence Endpoints

### Profile Completion
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/profile/completion` | Bearer | Returns weighted profile completion breakdown (Personal 15%, Summary 10%, Education 15%, Skills 20%, Experience 15%, Projects 15%, Certifications 10%). Counts only verified data. |

### Education (`/api/v1/education`)
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/education` | Bearer | List education records chronologically. |
| POST | `/education` | Bearer | Add an education record. |
| PUT | `/education/:id` | Bearer | Update an owned education record. |
| DELETE | `/education/:id` | Bearer | Delete an owned education record. |

### Skills (`/api/v1/skills`)
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/skills?search=&category=` | Bearer | List candidate skills with optional search and category filter. |
| POST | `/skills` | Bearer | Add a skill (normalized & deduplicated against canonical catalog). |
| PUT | `/skills/:id` | Bearer | Update skill category, level, years, or `isVerified`. |
| DELETE | `/skills/:id` | Bearer | Remove a skill from the candidate profile. |

### Experience (`/api/v1/experience`)
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/experience` | Bearer | List internships, freelance, and full-time experience chronologically. |
| POST | `/experience` | Bearer | Add experience record. |
| PUT | `/experience/:id` | Bearer | Update an owned experience record. |
| DELETE | `/experience/:id` | Bearer | Delete an owned experience record. |

### Projects (`/api/v1/projects`)
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/projects` | Bearer | List projects ordered by `displayOrder`. |
| POST | `/projects` | Bearer | Add project. |
| PATCH | `/projects/reorder` | Bearer | Reorder owned projects (`{ orderedIds: string[] }`). |
| PUT | `/projects/:id` | Bearer | Update an owned project. |
| DELETE | `/projects/:id` | Bearer | Delete an owned project. |

### Certifications (`/api/v1/certifications`)
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/certifications` | Bearer | List certifications ordered by `issueDate`. |
| POST | `/certifications` | Bearer | Add certification. |
| PUT | `/certifications/:id` | Bearer | Update an owned certification. |
| DELETE | `/certifications/:id` | Bearer | Delete an owned certification. |

### Resumes & AI Extraction (`/api/v1/resumes`)
| Method | Path | Auth | Rate Limited | Description |
|--------|------|------|--------------|-------------|
| POST | `/resumes/upload` | Bearer | No | Multipart upload (`file`, optional `title`). Validates extension, MIME type, magic bytes, and size (5 MB default). Stores privately. |
| GET | `/resumes` | Bearer | No | List user resumes with version metadata and extraction status (never exposes `storageKey`). |
| GET | `/resumes/:id` | Bearer | No | Get single owned resume. |
| GET | `/resumes/:id/download` | Bearer | No | Authenticated private file download (`Content-Disposition: attachment`, `nosniff`). |
| PATCH | `/resumes/:id/primary` | Bearer | No | Mark resume as primary. |
| DELETE | `/resumes/:id` | Bearer | No | Delete resume and private stored object. |
| POST | `/resumes/:id/extract` | Bearer | Yes | Extracts text (PDF/DOCX), detects scanned PDFs (`422 OCR_REQUIRED`), runs Gemini structured extraction, validates with Zod, logs sanitized LangSmith metadata, saves draft. |
| GET | `/resumes/:id/extraction` | Bearer | No | Get extraction status and draft JSON for user review. |
| POST | `/resumes/:id/confirm-extraction` | Bearer | No | Saves user-approved/edited extraction draft into verified profile, skills (`isVerified: true`), education, experience, projects, and certifications. |

---

## Phase 3: AI Job Discovery Engine Endpoints

### Jobs (`/api/v1/jobs`)
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/jobs` | Bearer | Search & filter tenant jobs (`search`, `keyword`, `location`, `remoteType`, `employmentType`, `experienceLevel`, `source`, `page`, `limit`, `sortBy`). |
| GET | `/jobs/:id` | Bearer | Get single job detail including `isSaved` state. |
| POST | `/jobs/manual` | Bearer | Manually create a validated job (deduplicated & matched against active job alerts). |
| POST | `/jobs/submit-url` | Bearer | SSRF-protected metadata/JSON-LD inspection for permitted public job URLs. Falls back cleanly to manual entry if blocked, restricted, or lacking structured metadata. |

### Saved Jobs (`/api/v1/saved-jobs`)
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/saved-jobs` | Bearer | List saved jobs for authenticated user & tenant. |
| POST | `/saved-jobs/:jobId` | Bearer | Save a job with optional `notes` and `status`. |
| PATCH | `/saved-jobs/:jobId` | Bearer | Update `notes` and/or `status` (`SAVED`, `SHORTLISTED`, `PREPARING`, `APPLIED`, `ARCHIVED`). |
| DELETE | `/saved-jobs/:jobId` | Bearer | Remove a saved job. |

### Job Alerts (`/api/v1/job-alerts`)
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/job-alerts` | Bearer | List user job alerts. |
| POST | `/job-alerts` | Bearer | Create a personalized job alert. |
| PUT | `/job-alerts/:id` | Bearer | Update an alert. |
| DELETE | `/job-alerts/:id` | Bearer | Delete an alert. |
| PATCH | `/job-alerts/:id/toggle` | Bearer | Toggle alert `isActive`. |
| GET | `/job-alerts/notifications` | Bearer | List job alert notifications. |
| PATCH | `/job-alerts/notifications/:id/read` | Bearer | Mark notification as read. |

### Job Sources (`/api/v1/job-sources`)
| Method | Path | Auth | Role | Description |
|--------|------|------|------|-------------|
| GET | `/job-sources` | Bearer | Any | List canonical source catalog with honest connection & compliance status. |
| GET | `/job-sources/:id/status` | Bearer | Any | Check live status of a job source adapter. |
| POST | `/job-sources/:id/sync` | Bearer | `OWNER`, `ADMIN` | Trigger authorized ingestion (BullMQ when `REDIS_URL` is configured, inline fallback otherwise). |
| GET | `/job-sources/ingestion-logs` | Bearer | `OWNER`, `ADMIN` | View recent ingestion audit logs. |

---

## Phase 4: AI Job Description Analyzer Endpoints

| Method | Path | Auth | Rate Limited | Description |
|--------|------|------|--------------|-------------|
| POST | `/jobs/:jobId/analyze` | Bearer | Yes | Analyzes job description with Gemini (`@google/genai`), validates with Zod, caches by SHA-256 `descriptionHash` to reuse unchanged analyses. Supports `{ sync: false }` for BullMQ queue mode when Redis is configured. |
| GET | `/jobs/:jobId/analysis` | Bearer | No | Returns latest completed analysis for the job, plus `stale: boolean` if description changed since last run. |
| GET | `/jobs/:jobId/analysis/history` | Bearer | No | Returns chronological analysis run history. |
| POST | `/jobs/:jobId/analysis/reanalyze` | Bearer | Yes | Forces a fresh Gemini analysis even if description hash matches. |
| GET | `/job-analysis/:analysisId` | Bearer | No | Returns a specific analysis record (tenant-verified via `Job.tenantId`). |

---

## Phase 5: AI Skill Matching Engine Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/jobs/:jobId/match` | Bearer | Computes transparent compatibility score using verified candidate profile, skills (`isVerified: true`), education, experience, projects, certifications, and the latest Phase 4 `JobAnalysis`. |
| GET | `/jobs/:jobId/match` | Bearer | Returns the saved match report for a job. |
| GET | `/matches` | Bearer | Lists all matched jobs ranked by `overallScore` with summary counts (`?minScore=&confidence=&search=`). |
| POST | `/matches/run-all` | Bearer | Runs skill matching across all analyzed active jobs in the workspace. |
| GET | `/matches/taxonomy` | Bearer | Returns the canonical skill normalization taxonomy including synonyms, related skills, and negative-confusion guards. |
| GET | `/matches/:matchId` | Bearer | Returns a specific match report (tenant + owner verified). |

## Phase 6 — AI Resume Generator & PDF Export

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/resume-generator/templates` | Bearer | Lists the 4 built-in ATS-friendly resume templates (`ats-classic`, `modern-professional`, `minimal`, `developer`). |
| POST | `/resume-generator/generate` | Bearer | Generates a strictly factual, job-tailored resume from verified candidate profile, Phase 4 `JobAnalysis`, and optional Phase 5 `JobMatch`. Rate-limited. Returns `400 JOB_ANALYSIS_REQUIRED` if unanalyzed. |
| GET | `/generated-resumes` | Bearer | Lists the authenticated user's generated resumes (`?jobId=&search=`). |
| GET | `/generated-resumes/:id` | Bearer | Returns a specific generated resume, its ATS optimization report, validation warnings, and sanitized export metadata. |
| PUT | `/generated-resumes/:id` | Bearer | Saves editable content, title, or template changes, appends a new history version, and recomputes the deterministic ATS report. |
| DELETE | `/generated-resumes/:id` | Bearer | Deletes a generated resume and cleans up its private PDF exports. |
| GET | `/generated-resumes/:id/history` | Bearer | Lists saved version snapshots for the resume. |
| GET | `/generated-resumes/:id/preview-html` | Bearer | Returns sanitized A4 HTML preview (`?templateKey=`). |
| POST | `/generated-resumes/:id/export-pdf` | Bearer | Renders the selected template via headless Chromium (`puppeteer-core`) into A4 PDF with selectable text and stores it in private storage. |
| GET | `/generated-resumes/:id/exports` | Bearer | Lists PDF export metadata (never exposes internal storage paths). |
| GET | `/generated-resumes/:id/exports/:exportId/download` | Bearer | Streams the exported PDF securely after verifying tenant and user ownership. |

## Phase 7 — LangSmith Integration, AI Observability & Evaluation *(Admin / Owner Only)*

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/observability/overview` | Bearer (OWNER/ADMIN) | Returns request counts, success rate, average latency, provider-reported token totals, and LangSmith integration health. |
| GET | `/observability/metrics` | Bearer (OWNER/ADMIN) | Daily aggregated time-series and model-wise usage rollups. |
| GET | `/observability/workflows` | Bearer (OWNER/ADMIN) | Per-workflow execution summary and error category frequency. |
| GET | `/observability/executions` | Bearer (OWNER/ADMIN) | Paginated anonymized execution log (`?workflowType=&status=&page=&limit=`). |
| GET | `/observability/executions/:id` | Bearer (OWNER/ADMIN) | Returns metadata for a single execution (strictly tenant-scoped). |
| GET | `/observability/integration-status` | Bearer (OWNER/ADMIN) | Returns LangSmith connection status and active project URL (never exposes API keys). |
| GET | `/ai-evaluation/datasets` | Bearer (OWNER/ADMIN) | Lists synthetic evaluation datasets across all 4 workflows (zero real PII). |
| GET | `/ai-evaluation/runs` | Bearer (OWNER/ADMIN) | Lists recent evaluation runs and results. |
| GET | `/ai-evaluation/runs/:id` | Bearer (OWNER/ADMIN) | Returns a specific evaluation run with check-level results. |
| POST | `/ai-evaluation/run` | Bearer (OWNER/ADMIN) | Runs all or one synthetic dataset (`{ datasetName? }`) and stores rubric pass rates. |

## Phase 8 — Greenhouse Job Board API Integration

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/job-sources/greenhouse` | Bearer (OWNER/ADMIN) | Lists configured Greenhouse company board tokens with sync status and open job count. |
| POST | `/job-sources/greenhouse/test` | Bearer (OWNER/ADMIN) | Live-tests a Greenhouse board token against `https://boards-api.greenhouse.io` (SSRF-allowlisted). |
| POST | `/job-sources/greenhouse` | Bearer (OWNER/ADMIN) | Validates and adds a Greenhouse company board token. |
| PATCH | `/job-sources/greenhouse/:id/toggle` | Bearer (OWNER/ADMIN) | Activates or pauses automatic synchronization for a company board. |
| DELETE | `/job-sources/greenhouse/:id` | Bearer (OWNER/ADMIN) | Removes a Greenhouse company board configuration. |
| POST | `/job-sources/greenhouse/:id/sync` | Bearer (OWNER/ADMIN) | Rate-limited manual sync for one board. Creates/updates jobs and expires missing jobs ONLY on complete successful fetch. |
| POST | `/job-sources/greenhouse/sync-all` | Bearer (OWNER/ADMIN) | Rate-limited manual sync across all active Greenhouse boards. |
| GET | `/jobs` | Bearer | Returns active tenant jobs AND globally shared Greenhouse jobs (`isGlobal: true`), supporting `?search=&company=&department=&location=&remoteType=&employmentType=&page=&limit=`. |
