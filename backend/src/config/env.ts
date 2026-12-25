import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters long'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
  REFRESH_TOKEN_REMEMBER_TTL_DAYS: z.coerce.number().int().positive().default(30),
  CORS_ALLOWED_ORIGINS: z.string().default('http://localhost:5173,http://127.0.0.1:5173'),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  COOKIE_DOMAIN: z.string().optional(),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(14).default(12),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(100),
  AUTH_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(15),

  // Phase 2: Resume Upload & Private Storage
  MAX_RESUME_FILE_SIZE_MB: z.coerce.number().positive().max(25).default(5),
  STORAGE_PROVIDER: z.enum(['local', 'supabase', 's3']).default('local'),
  LOCAL_STORAGE_DIR: z.string().default('.private-storage'),
  EXTRACTION_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(10),

  // Supabase Storage (private bucket)
  SUPABASE_URL: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_STORAGE_BUCKET: z.string().default('jobpilot-resumes-private'),

  // S3-compatible Storage (private bucket)
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default('us-east-1'),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),

  // Phase 2: Gemini AI Extraction (server-side only)
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().positive().default(45000),

  // Phase 2: LangSmith Observability (server-side only, optional)
  LANGSMITH_TRACING: z
    .enum(['true', 'false'])
    .optional()
    .default('false')
    .transform((v) => v === 'true'),
  LANGSMITH_API_KEY: z.string().optional(),
  LANGSMITH_ENDPOINT: z.string().default('https://api.smith.langchain.com'),
  LANGSMITH_PROJECT_DEV: z.string().default('jobpilot-ai-resume-dev'),
  LANGSMITH_PROJECT_PROD: z.string().default('jobpilot-ai-resume-prod'),
});

export type Env = Omit<
  z.infer<typeof envSchema>,
  'CORS_ALLOWED_ORIGINS' | 'COOKIE_SECURE' | 'LANGSMITH_TRACING'
> & {
  CORS_ALLOWED_ORIGINS: string[];
  COOKIE_SECURE: boolean;
  LANGSMITH_TRACING: boolean;
  MAX_RESUME_FILE_SIZE_BYTES: number;
};

let cachedEnv: Env | null = null;

export function getEnv(): Env {
  if (cachedEnv) return cachedEnv;

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  const origins = parsed.data.CORS_ALLOWED_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.includes('*')) {
    throw new Error('CORS_ALLOWED_ORIGINS cannot contain wildcard "*" when credentials are enabled.');
  }

  cachedEnv = {
    ...parsed.data,
    CORS_ALLOWED_ORIGINS: origins,
    COOKIE_SECURE:
      parsed.data.COOKIE_SECURE ?? parsed.data.NODE_ENV === 'production',
    MAX_RESUME_FILE_SIZE_BYTES: Math.floor(parsed.data.MAX_RESUME_FILE_SIZE_MB * 1024 * 1024),
  };

  return cachedEnv;
}

export function resetEnvCache(): void {
  cachedEnv = null;
}
