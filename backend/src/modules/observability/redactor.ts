import crypto from 'node:crypto';

const SENSITIVE_KEY_PATTERN =
  /password|passwd|secret|token|authorization|cookie|api[-_]?key|apikey|email|phone|mobile|ssn|address|resumeText|rawText|rawContent|jobDescription|description|fileUrl|signedUrl|privateKey/i;

const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_PATTERN = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/g;
const SECRET_TOKEN_PATTERN =
  /(?:lsv2_[a-zA-Z0-9_]+|AIza[0-9A-Za-z\-_]{20,}|AQ\.[0-9A-Za-z\-_]{20,}|Bearer\s+[A-Za-z0-9\-_.]+)/g;

export function pseudonymizeId(value: string): string {
  return crypto.createHash('sha256').update(`jobpilot-obs:${value}`).digest('hex').slice(0, 16);
}

export function redactString(input: string, maxLength = 400): string {
  const redacted = input
    .replace(SECRET_TOKEN_PATTERN, '[REDACTED_SECRET]')
    .replace(EMAIL_PATTERN, '[REDACTED_EMAIL]')
    .replace(PHONE_PATTERN, '[REDACTED_PHONE]');

  return redacted.length > maxLength ? `${redacted.slice(0, maxLength)}…` : redacted;
}

/**
 * Recursively strips/redacts sensitive keys, PII (emails, phones), API keys,
 * passwords, JWTs, and raw resume/job text before sending ANY telemetry to
 * LangSmith or PostgreSQL observability tables.
 */
export function redactSensitiveData<T = unknown>(value: T, depth = 0): T {
  if (depth > 5 || value === null || value === undefined) {
    return value;
  }

  if (typeof value === 'string') {
    return redactString(value) as unknown as T;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => redactSensitiveData(item, depth + 1)) as unknown as T;
  }

  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redactSensitiveData(val, depth + 1);
      }
    }
    return out as T;
  }

  return '[UNSUPPORTED_TYPE]' as unknown as T;
}

export function classifyErrorCategory(errorCode?: string | null, status?: string): string {
  if (status === 'SUCCESS') return 'NONE';
  if (status === 'OCR_REQUIRED') return 'OCR_REQUIRED';
  const code = (errorCode ?? status ?? 'UNKNOWN').toUpperCase();
  if (code.includes('TIMEOUT')) return 'TIMEOUT';
  if (code.includes('RATE_LIMIT') || code.includes('429')) return 'RATE_LIMIT';
  if (code.includes('VALIDATION')) return 'VALIDATION_FAILURE';
  if (code.includes('EMPTY')) return 'EMPTY_MODEL_RESPONSE';
  if (code.includes('EXTRACTION') || code.includes('PARSE')) return 'EXTRACTION_ERROR';
  if (code.includes('AI_') || code.includes('GEMINI')) return 'GEMINI_API_FAILURE';
  return 'WORKFLOW_FAILURE';
}
