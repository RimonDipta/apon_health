import type { UserRole } from '../../types/auth.types.js';

export interface AuditEventInput {
  actorUserId: string | null;
  actorRole: UserRole | 'SYSTEM';
  branchId: string | null;
  action: string;
  resourceType: string;
  resourceId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
}
