import type { QueueStatus } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { emitBranchQueueEvent } from '../../realtime/socket.js';
import type { AuthUser } from '../../types/auth.types.js';
import { AppError } from '../../utils/AppError.js';
import { getTodayBusinessDateString } from '../../utils/timezone.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import type { RequestContext } from '../auth/auth.service.js';
import { findPatientByUserId } from '../patients/patients.repository.js';
import {
  callNextQueueEntryAtomic,
  createQueueEntryAtomic,
  findActiveQueueByAppointment,
  findQueueEntries,
  findQueueEntryById,
  transitionQueueEntryAtomic,
} from './queue.repository.js';
import type {
  CallNextQueueInput,
  CheckInQueueInput,
  ListQueueQuery,
} from './queue.schema.js';

function resolveBranch(actor: AuthUser, requestedBranchId?: string): string {
  const branchId =
    requestedBranchId ?? actor.branchId ?? actor.allowedBranchIds[0];
  if (!branchId) {
    throw new AppError('Branch context is required', 400, 'BRANCH_REQUIRED');
  }

  if (actor.role !== 'SUPER_ADMIN') {
    const allowed =
      actor.allowedBranchIds.includes(branchId) || actor.branchId === branchId;
    if (!allowed) {
      throw new AppError(
        'Access restricted to your assigned branch',
        403,
        'BRANCH_ACCESS_DENIED',
      );
    }
  }

  return branchId;
}

export async function listQueueService(actor: AuthUser, query: ListQueueQuery) {
  const dateStr = query.date ?? getTodayBusinessDateString();
  const queueDate = new Date(`${dateStr}T00:00:00.000Z`);

  if (actor.role === 'PATIENT') {
    const selfPatient = await findPatientByUserId(actor.userId);
    if (!selfPatient) {
      return { items: [], waitingCount: 0, date: dateStr };
    }
    const items = await findQueueEntries({
      queueDate,
      patientId: selfPatient.id,
    });
    return {
      items,
      waitingCount: items.filter((i) => i.status === 'WAITING').length,
      date: dateStr,
    };
  }

  let branchIds: string[] | undefined;
  if (actor.role === 'SUPER_ADMIN') {
    branchIds = query.branchId ? [query.branchId] : undefined;
  } else {
    branchIds = [resolveBranch(actor, query.branchId)];
  }

  const items = await findQueueEntries({
    branchIds,
    queueDate,
    doctorId: query.doctorId,
    status: query.status as QueueStatus | undefined,
  });

  return {
    items,
    waitingCount: items.filter((i) => i.status === 'WAITING').length,
    date: dateStr,
  };
}

export async function checkInQueueService(
  actor: AuthUser,
  input: CheckInQueueInput,
  ctx: RequestContext,
) {
  const branchId = resolveBranch(actor, input.branchId);

  if (input.appointmentId) {
    const existing = await findActiveQueueByAppointment(input.appointmentId);
    if (existing) {
      throw new AppError(
        `Appointment already has queue token ${existing.tokenCode}`,
        409,
        'DUPLICATE_QUEUE_ENTRY',
      );
    }
  }

  const branch = await prisma.branch.findUnique({
    where: { id: branchId },
    select: { id: true, code: true, isActive: true },
  });
  if (!branch || !branch.isActive) {
    throw new AppError('Branch not found or inactive', 404, 'BRANCH_NOT_FOUND');
  }

  const dateStr = getTodayBusinessDateString();
  const queueDate = new Date(`${dateStr}T00:00:00.000Z`);

  const entry = await createQueueEntryAtomic({
    branchId,
    branchCode: branch.code,
    queueDate,
    departmentCode: input.departmentCode.toUpperCase(),
    patientId: input.patientId,
    doctorId: input.doctorId ?? null,
    appointmentId: input.appointmentId ?? null,
    priority: input.priority,
  });

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId,
    action: 'QUEUE_CHECKED_IN',
    resourceType: 'QUEUE_ENTRY',
    resourceId: entry.id,
    metadata: { tokenCode: entry.tokenCode, serialNumber: entry.serialNumber },
    ...ctx,
  });

  emitBranchQueueEvent(branchId, {
    action: 'CHECKED_IN',
    queueEntryId: entry.id,
    patientUserId: entry.patient.userId,
  });

  return entry;
}

export async function callNextQueueService(
  actor: AuthUser,
  input: CallNextQueueInput,
  ctx: RequestContext,
) {
  const branchId = resolveBranch(actor, input.branchId);
  const dateStr = getTodayBusinessDateString();
  const queueDate = new Date(`${dateStr}T00:00:00.000Z`);

  const result = await callNextQueueEntryAtomic({
    branchId,
    queueDate,
    doctorId: input.doctorId,
    departmentCode: input.departmentCode?.toUpperCase(),
  });

  if (result === null) {
    throw new AppError('No waiting patients in queue', 404, 'QUEUE_EMPTY');
  }

  if (result === 'CONFLICT') {
    throw new AppError(
      'Patient was already called by another staff member',
      409,
      'QUEUE_CONFLICT',
    );
  }

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId,
    action: 'QUEUE_CALLED_NEXT',
    resourceType: 'QUEUE_ENTRY',
    resourceId: result.id,
    metadata: { tokenCode: result.tokenCode },
    ...ctx,
  });

  emitBranchQueueEvent(branchId, {
    action: 'CALLED',
    queueEntryId: result.id,
    patientUserId: result.patient.userId,
  });

  return result;
}

async function performQueueTransition(
  actor: AuthUser,
  id: string,
  allowedFrom: QueueStatus[],
  toStatus: QueueStatus,
  auditAction: string,
  ctx: RequestContext,
) {
  const existing = await findQueueEntryById(id);
  if (!existing) {
    throw new AppError('Queue entry not found', 404, 'QUEUE_ENTRY_NOT_FOUND');
  }

  resolveBranch(actor, existing.branchId);

  const updated = await transitionQueueEntryAtomic({
    id,
    allowedFrom,
    toStatus,
  });

  if (!updated) {
    throw new AppError(
      `Queue entry cannot transition to ${toStatus} from ${existing.status}`,
      409,
      'INVALID_QUEUE_TRANSITION',
    );
  }

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: existing.branchId,
    action: auditAction,
    resourceType: 'QUEUE_ENTRY',
    resourceId: id,
    metadata: { from: existing.status, to: toStatus },
    ...ctx,
  });

  emitBranchQueueEvent(existing.branchId, {
    action: toStatus,
    queueEntryId: id,
    patientUserId: existing.patient.userId,
  });

  return updated;
}

export function recallQueueService(
  actor: AuthUser,
  id: string,
  ctx: RequestContext,
) {
  return performQueueTransition(
    actor,
    id,
    ['CALLED'],
    'CALLED',
    'QUEUE_RECALLED',
    ctx,
  );
}

export function skipQueueService(
  actor: AuthUser,
  id: string,
  ctx: RequestContext,
) {
  return performQueueTransition(
    actor,
    id,
    ['WAITING', 'CALLED'],
    'SKIPPED',
    'QUEUE_SKIPPED',
    ctx,
  );
}

export function startConsultationQueueService(
  actor: AuthUser,
  id: string,
  ctx: RequestContext,
) {
  return performQueueTransition(
    actor,
    id,
    ['CALLED', 'WAITING'],
    'IN_PROGRESS',
    'QUEUE_STARTED',
    ctx,
  );
}

export function completeQueueService(
  actor: AuthUser,
  id: string,
  ctx: RequestContext,
) {
  return performQueueTransition(
    actor,
    id,
    ['IN_PROGRESS'],
    'COMPLETED',
    'QUEUE_COMPLETED',
    ctx,
  );
}

export function requeueSkippedService(
  actor: AuthUser,
  id: string,
  ctx: RequestContext,
) {
  return performQueueTransition(
    actor,
    id,
    ['SKIPPED'],
    'WAITING',
    'QUEUE_REQUEUED',
    ctx,
  );
}
