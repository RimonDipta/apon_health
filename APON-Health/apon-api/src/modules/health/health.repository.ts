import { prisma } from '../../config/database.js';

export interface DatabaseHealthCheck {
  status: 'up' | 'down';
  latencyMs: number | null;
}

export async function checkDatabaseConnection(): Promise<DatabaseHealthCheck> {
  const startedAt = process.hrtime.bigint();
  try {
    await prisma.$queryRaw`SELECT 1`;
    const latencyMs =
      Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    return {
      status: 'up',
      latencyMs: Number(latencyMs.toFixed(2)),
    };
  } catch {
    return {
      status: 'down',
      latencyMs: null,
    };
  }
}
