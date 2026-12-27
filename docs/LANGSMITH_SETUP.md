# LangSmith Integration & AI Observability Setup Guide

JobPilot AI integrates the official **`langsmith` TypeScript SDK** with privacy-first redaction, parent-child workflow tracing, PostgreSQL execution metrics, and a synthetic evaluation suite.

## 1. Create a LangSmith Account
1. Visit https://smith.langchain.com/ and sign up or log in.
2. Select your organization/workspace.

## 2. Generate a LangSmith API Key
1. Go to **Settings → API Keys** inside LangSmith.
2. Click **Create API Key** and copy the generated key (`lsv2_...`).
3. **Never** commit this key to git or place it in `frontend/.env`.

## 3. Configure Backend Environment Variables
Copy `backend/.env.example` to `backend/.env` and set:

```env
LANGSMITH_TRACING=true
LANGSMITH_API_KEY="your_langsmith_api_key"
LANGSMITH_ENDPOINT="https://api.smith.langchain.com"

# Use one project per environment — NEVER one project per SaaS user.
LANGSMITH_PROJECT="jobpilot-development"
LANGSMITH_PROJECT_DEV="jobpilot-development"
LANGSMITH_PROJECT_TEST="jobpilot-testing"
LANGSMITH_PROJECT_PROD="jobpilot-production"

# Existing Gemini configuration (server-side only)
GEMINI_API_KEY="your_gemini_api_key"
GEMINI_MODEL="gemini-2.5-flash"
```

## 4. What Gets Traced (Parent-Child Structure)
Every AI workflow emits a root chain run with linked child spans:
- **Resume Extraction (`resume_structured_extraction`)**: `resume_text_extraction` → `gemini_structured_resume_parse`
- **Job Description Analyzer (`job_description_analysis`)**: `gemini_jd_extraction`
- **AI Skill Matching (`ai_skill_matching`)**: `skill_normalization_and_scoring`
- **AI Resume Generator (`ai_resume_generation`)**: `gemini_tailored_content_generation` → `factuality_guard_and_ats_optimizer`

## 5. Privacy & Redaction Guarantees
Before any trace leaves the backend:
- Passwords, JWTs, cookies, `Authorization` headers, and API keys are stripped.
- Emails and phone numbers are replaced with `[REDACTED_EMAIL]` / `[REDACTED_PHONE]`.
- Raw resume text, uploaded files, private storage URLs, and full job descriptions are **never** traced.
- User and tenant identifiers are replaced with deterministic SHA-256 pseudonymous hashes.

## 6. Inspecting Traces & Running Evaluations
1. Start the backend (`npm run dev` in `jobpilot-ai/backend`) and frontend (`npm run dev` in `jobpilot-ai/frontend`).
2. Log in as a workspace **OWNER** or **ADMIN**.
3. Open **AI Observability** (`/dashboard/ai-observability`) to view:
   - Integration status (`CONNECTED`, `DISCONNECTED`, `NOT_CONFIGURED`)
   - Total/success/failed requests, latency, and actually reported token counts
   - Workflow monitoring table & error frequency breakdown
   - Anonymized execution log with filters & pagination
   - **Synthetic AI Evaluation Suite** (click **Run All Evaluations**)
4. Click **Open LangSmith** to jump directly to the active project in the LangSmith console.

## 7. Troubleshooting
- **`NOT_CONFIGURED` status:** Ensure `LANGSMITH_TRACING=true` and `LANGSMITH_API_KEY` is non-empty in `backend/.env`, then restart the backend.
- **`DISCONNECTED` / 401 / 403 errors:** Verify your API key has not expired and matches the region endpoint (`https://api.smith.langchain.com` vs. EU `https://eu.api.smith.langchain.com`).
- **Missing token usage:** Token counts are recorded strictly when returned by Gemini's `usageMetadata`; otherwise displayed as `Unavailable` (never fabricated).
- **Graceful degradation:** If LangSmith is unreachable, JobPilot AI logs a sanitized warning and continues all user AI workflows normally.
