import { z } from 'zod';

export const appEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(3000),
  API_PREFIX: z.string().default('api/v1'),
  DATABASE_URL: z.string().min(1),
  DATABASE_APP_URL: z.preprocess((value) => (value === '' ? undefined : value), z.string().min(1).optional()),
  RLS_PREFLIGHT_MODE: z.preprocess((value) => (value === '' ? undefined : value), z.enum(['strict', 'warn', 'off']).default('warn')),
  REDIS_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('7d'),
  PASSWORD_RESET_TTL: z.string().default('1h'),
  REFRESH_COOKIE_NAME: z.string().default('wtp_refresh'),
  APP_BASE_URL: z.string().url().default('http://localhost'),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:5174'),
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  STORAGE_LOCAL_PATH: z.string().default('./storage'),
  S3_ENDPOINT: z.string().optional(),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  S3_REGION: z.string().default('us-east-1'),
  MAIL_FROM: z.string().default('no-reply@example.invalid'),
  SMTP_URL: z.string().optional(),
  RATE_LIMIT_TTL: z.coerce.number().int().positive().default(60),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  QUEUE_ENABLED: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .default('true')
    .transform((value) => typeof value === 'boolean' ? value : value === 'true'),
});

export type AppEnv = z.infer<typeof appEnvSchema>;

export function parseAppEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  return appEnvSchema.parse(source);
}

export function corsOrigins(env: AppEnv): string[] {
  return env.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}
