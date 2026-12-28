import { env } from '../../config/env.js';
import { checkDatabaseConnection } from './health.repository.js';
import type { HealthCheckResult } from './health.schema.js';

export async function getSystemHealth(): Promise<HealthCheckResult> {
  const database = await checkDatabaseConnection();
  const isHealthy = database.status === 'up';

  return {
    status: isHealthy ? 'ok' : 'degraded',
    service: env.APP_NAME,
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Number(process.uptime().toFixed(2)),
    checks: {
      database,
    },
  };
}
