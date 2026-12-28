import type { Request, Response } from 'express';
import { getSystemHealth } from './health.service.js';

export async function getHealthController(
  _req: Request,
  res: Response,
): Promise<void> {
  const health = await getSystemHealth();
  const statusCode = health.status === 'ok' ? 200 : 503;

  res.status(statusCode).json({
    success: health.status === 'ok',
    data: health,
  });
}
