import { ConfigService } from '@nestjs/config';
import { AppEnv, parseAppEnv } from '@wtp/config';

const envKeys = [
  'NODE_ENV',
  'API_PORT',
  'API_PREFIX',
  'DATABASE_URL',
  'DATABASE_APP_URL',
  'RLS_PREFLIGHT_MODE',
  'REDIS_URL',
  'JWT_ACCESS_SECRET',
  'JWT_ACCESS_TTL',
  'JWT_REFRESH_TTL',
  'REFRESH_COOKIE_NAME',
  'APP_BASE_URL',
  'CORS_ORIGINS',
  'STORAGE_DRIVER',
  'STORAGE_LOCAL_PATH',
  'S3_ENDPOINT',
  'S3_BUCKET',
  'S3_ACCESS_KEY',
  'S3_SECRET_KEY',
  'S3_REGION',
  'MAIL_FROM',
  'SMTP_URL',
  'RATE_LIMIT_TTL',
  'RATE_LIMIT_MAX',
  'QUEUE_ENABLED',
] as const;

export function readEnv(config: ConfigService): AppEnv {
  const source: Record<string, string | undefined> = {};
  for (const key of envKeys) {
    source[key] = config.get<string>(key);
  }
  return parseAppEnv(source as NodeJS.ProcessEnv);
}
