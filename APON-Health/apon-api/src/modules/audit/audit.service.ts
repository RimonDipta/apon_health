import type { Prisma } from '@prisma/client';
import { logger } from '../../config/logger.js';
import { createAuditLog } from './audit.repository.js';
import type { AuditEventInput } from './audit.types.js';

export async function recordAuditEvent(
  input: AuditEventInput,
  tx?: Prisma.TransactionClient,
): Promise<void> {
  try {
    await createAuditLog(input, tx);
  } catch (error) {
    if (tx) {
      throw error;
    }
    logger.error(
      { action: input.action, resourceType: input.resourceType, err: error },
      'Failed to persist audit event',
    );
  }
}
