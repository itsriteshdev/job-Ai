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
