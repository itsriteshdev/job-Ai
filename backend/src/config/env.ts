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

  // Phase 2/7: LangSmith Observability (server-side only, optional)
  LANGSMITH_TRACING: z
    .enum(['true', 'false'])
    .optional()
    .default('false')
    .transform((v) => v === 'true'),
  LANGSMITH_API_KEY: z.string().optional(),
  LANGSMITH_ENDPOINT: z.string().default('https://api.smith.langchain.com'),
  LANGSMITH_PROJECT: z.string().optional(),
  LANGSMITH_PROJECT_DEV: z.string().default('jobpilot-development'),
  LANGSMITH_PROJECT_TEST: z.string().default('jobpilot-testing'),
  LANGSMITH_PROJECT_PROD: z.string().default('jobpilot-production'),

  // Phase 3: Redis & BullMQ Background Ingestion (optional for local dev)
  REDIS_URL: z.string().optional(),

  // Phase 3: Authorized Job Source Credentials (server-side only)
  ADZUNA_APP_ID: z.string().optional(),
  ADZUNA_APP_KEY: z.string().optional(),
  ADZUNA_COUNTRY: z.string().default('us'),
  GREENHOUSE_BOARD_TOKENS: z.string().optional(),
  URL_FETCH_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),

  // Phase 4: AI Job Description Analyzer (server-side only)
  JOB_ANALYSIS_MAX_DESCRIPTION_LENGTH: z.coerce.number().int().min(500).max(100000).default(25000),
  JOB_ANALYSIS_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  JOB_ANALYSIS_CONCURRENCY: z.coerce.number().int().min(1).max(10).default(2),
  JOB_ANALYSIS_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(15),

  // Phase 5: AI Skill Matching Engine (optional embedding enhancement)
  GEMINI_EMBEDDING_MODEL: z.string().default('text-embedding-004'),
  USE_EMBEDDING_MATCHING: z
    .enum(['true', 'false'])
    .optional()
    .default('false')
    .transform((v) => v === 'true'),

  // Phase 6: AI Resume Generator & Server-Side PDF Export
  PUPPETEER_EXECUTABLE_PATH: z.string().optional(),
  RESUME_GEN_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(15),
  RESUME_GEN_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),

  // Phase 8: Greenhouse Job Board API Integration & Scheduled Sync
  GREENHOUSE_SYNC_INTERVAL_MINUTES: z.coerce.number().int().min(0).max(1440).default(0),
  GREENHOUSE_SYNC_MAX_JOBS_PER_BOARD: z.coerce.number().int().min(1).max(500).default(100),
  GREENHOUSE_SYNC_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(10),
  GREENHOUSE_API_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30000).default(10000),
});

export type Env = Omit<
  z.infer<typeof envSchema>,
  'CORS_ALLOWED_ORIGINS' | 'COOKIE_SECURE' | 'LANGSMITH_TRACING'
> & {
  CORS_ALLOWED_ORIGINS: string[];
  COOKIE_SECURE: boolean;
  LANGSMITH_TRACING: boolean;
  USE_EMBEDDING_MATCHING: boolean;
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
