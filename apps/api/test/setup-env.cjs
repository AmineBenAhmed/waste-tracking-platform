process.env.NODE_ENV ||= 'test';
require('dotenv').config({ path: require('node:path').resolve(__dirname, '../../../.env') });
process.env.DATABASE_URL ||= 'postgresql://waste:waste@localhost:5432/waste_tracking?schema=public';
process.env.REDIS_URL ||= 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET ||= 'test-secret-that-is-long-enough-for-validation';
process.env.QUEUE_ENABLED ||= 'false';
process.env.RLS_PREFLIGHT_MODE ||= 'warn';
