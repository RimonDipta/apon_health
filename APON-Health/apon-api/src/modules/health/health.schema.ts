import { z } from 'zod';

export const healthCheckResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  service: z.string(),
  environment: z.enum(['development', 'test', 'production']),
  timestamp: z.string(),
  uptimeSeconds: z.number(),
  checks: z.object({
    database: z.object({
      status: z.enum(['up', 'down']),
      latencyMs: z.number().nullable(),
    }),
  }),
});

export type HealthCheckResult = z.infer<typeof healthCheckResponseSchema>;
