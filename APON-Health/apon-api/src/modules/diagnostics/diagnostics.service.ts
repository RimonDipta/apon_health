import crypto from 'node:crypto';
import type { DiagnosticOrderStatus, Prisma } from '@prisma/client';
import { prisma } from '../../config/database.js';
import type { AuthUser } from '../../types/auth.types.js';
import { AppError } from '../../utils/AppError.js';
import { reportStorage } from '../../utils/storage.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import type { RequestContext } from '../auth/auth.service.js';
import { dispatchNotification } from '../notifications/notifications.service.js';
import { findPatientByUserId } from '../patients/patients.repository.js';
import {
  createDiagnosticOrderTransaction,
  createDiagnosticTestRecord,
  findDiagnosticCatalog,
  findDiagnosticItemWithOrder,
  findDiagnosticOrders,
  updateDiagnosticItemRecord,
} from './diagnostics.repository.js';
import type {
  CollectSampleInput,
  CreateDiagnosticOrderInput,
  CreateDiagnosticTestInput,
  EnterResultInput,
  ListDiagnosticOrdersQuery,
  RejectSampleInput,
} from './diagnostics.schema.js';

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

export async function listCatalogService(branchId?: string) {
  return findDiagnosticCatalog(branchId);
}

export async function createDiagnosticTestService(
  actor: AuthUser,
  input: CreateDiagnosticTestInput,
  ctx: RequestContext,
) {
  const created = await createDiagnosticTestRecord({
    code: input.code,
    name: input.name,
    category: input.category,
    sampleType: input.sampleType,
    turnaroundHours: input.turnaroundHours,
    basePrice: input.basePrice.toFixed(2),
  });

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: actor.branchId,
    action: 'DIAGNOSTIC_TEST_CREATED',
    resourceType: 'DIAGNOSTIC_TEST',
    resourceId: created.id,
    ...ctx,
  });

  return created;
}

export async function listDiagnosticOrdersService(
  actor: AuthUser,
  query: ListDiagnosticOrdersQuery,
) {
  if (actor.role === 'PATIENT') {
    const selfPatient = await findPatientByUserId(actor.userId);
    if (!selfPatient) return [];
    return findDiagnosticOrders({
      patientId: selfPatient.id,
      status: query.status as DiagnosticOrderStatus | undefined,
    });
  }

  let branchIds: string[] | undefined;
  if (actor.role === 'SUPER_ADMIN') {
    branchIds = query.branchId ? [query.branchId] : undefined;
  } else {
    branchIds = [resolveBranch(actor, query.branchId)];
  }

  return findDiagnosticOrders({
    branchIds,
    patientId: query.patientId,
    status: query.status as DiagnosticOrderStatus | undefined,
  });
}

export async function createDiagnosticOrderService(
  actor: AuthUser,
  input: CreateDiagnosticOrderInput,
  ctx: RequestContext,
) {
  const branchId = resolveBranch(actor, input.branchId);
  const branch = await prisma.branch.findUnique({
    where: { id: branchId },
    select: { id: true, code: true, isActive: true },
  });
  if (!branch || !branch.isActive) {
    throw new AppError('Branch not found or inactive', 404, 'BRANCH_NOT_FOUND');
  }

  const order = await createDiagnosticOrderTransaction({
    branchId,
    branchCode: branch.code,
    patientId: input.patientId,
    orderedByDoctorId: input.orderedByDoctorId ?? null,
    appointmentId: input.appointmentId ?? null,
    clinicalNotes: input.clinicalNotes ?? null,
    testIds: Array.from(new Set(input.testIds)),
  });

  if (!order) {
    throw new AppError(
      'One or more diagnostic tests were not found or are inactive',
      400,
      'INVALID_DIAGNOSTIC_TESTS',
    );
  }

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId,
    action: 'DIAGNOSTIC_ORDER_CREATED',
    resourceType: 'DIAGNOSTIC_ORDER',
    resourceId: order.id,
    metadata: { orderNo: order.orderNo },
    ...ctx,
  });

  return order;
}

export async function collectSampleService(
  actor: AuthUser,
  itemId: string,
  input: CollectSampleInput,
  ctx: RequestContext,
) {
  const existing = await findDiagnosticItemWithOrder(itemId);
  if (!existing) {
    throw new AppError('Diagnostic item not found', 404, 'ITEM_NOT_FOUND');
  }
  resolveBranch(actor, existing.order.branchId);

  if (existing.sampleStatus !== 'PENDING' && existing.sampleStatus !== 'REJECTED') {
    throw new AppError(
      `Sample cannot be collected from status ${existing.sampleStatus}`,
      409,
      'INVALID_SAMPLE_TRANSITION',
    );
  }

  const barcode =
    input.sampleBarcode ??
    `SMP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const updated = await updateDiagnosticItemRecord(
    itemId,
    existing.order.id,
    {
      sampleBarcode: barcode,
      sampleStatus: 'COLLECTED',
      collectedAt: new Date(),
      collectedByUser: { connect: { id: actor.userId } },
      rejectionReason: null,
    },
    'SAMPLE_COLLECTED',
  );

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: existing.order.branchId,
    action: 'SAMPLE_COLLECTED',
    resourceType: 'DIAGNOSTIC_ORDER_ITEM',
    resourceId: itemId,
    metadata: { barcode },
    ...ctx,
  });

  return updated;
}

export async function rejectSampleService(
  actor: AuthUser,
  itemId: string,
  input: RejectSampleInput,
  ctx: RequestContext,
) {
  const existing = await findDiagnosticItemWithOrder(itemId);
  if (!existing) {
    throw new AppError('Diagnostic item not found', 404, 'ITEM_NOT_FOUND');
  }
  resolveBranch(actor, existing.order.branchId);

  const updated = await updateDiagnosticItemRecord(
    itemId,
    existing.order.id,
    {
      sampleStatus: 'REJECTED',
      rejectionReason: input.reason,
    },
    'REJECTED',
  );

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: existing.order.branchId,
    action: 'SAMPLE_REJECTED',
    resourceType: 'DIAGNOSTIC_ORDER_ITEM',
    resourceId: itemId,
    metadata: { reason: input.reason },
    ...ctx,
  });

  return updated;
}

export async function enterResultService(
  actor: AuthUser,
  itemId: string,
  input: EnterResultInput,
  ctx: RequestContext,
) {
  const existing = await findDiagnosticItemWithOrder(itemId);
  if (!existing) {
    throw new AppError('Diagnostic item not found', 404, 'ITEM_NOT_FOUND');
  }
  resolveBranch(actor, existing.order.branchId);

  if (
    existing.sampleStatus === 'PENDING' ||
    existing.sampleStatus === 'REJECTED'
  ) {
    throw new AppError(
      'Cannot enter results for an uncollected or rejected sample',
      400,
      'SAMPLE_NOT_COLLECTED',
    );
  }

  let fileMeta:
    | {
        reportFileKey: string;
        reportFileName: string;
        reportMimeType: string;
        reportFileSize: number;
      }
    | undefined;

  if (input.attachment) {
    const buffer = Buffer.from(input.attachment.base64Content, 'base64');
    const saved = await reportStorage.saveReport({
      originalName: input.attachment.fileName,
      mimeType: input.attachment.mimeType,
      buffer,
    });
    fileMeta = {
      reportFileKey: saved.key,
      reportFileName: saved.fileName,
      reportMimeType: saved.mimeType,
      reportFileSize: saved.sizeBytes,
    };
  }

  const updated = await updateDiagnosticItemRecord(
    itemId,
    existing.order.id,
    {
      sampleStatus: 'PROCESSED',
      resultSummary: input.resultSummary,
      resultPayload: (input.resultPayload ?? undefined) as
        | Prisma.InputJsonValue
        | undefined,
      enteredByUser: { connect: { id: actor.userId } },
      enteredAt: new Date(),
      ...(fileMeta ?? {}),
    },
    'PENDING_APPROVAL',
  );

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: existing.order.branchId,
    action: 'DIAGNOSTIC_RESULT_ENTERED',
    resourceType: 'DIAGNOSTIC_ORDER_ITEM',
    resourceId: itemId,
    ...ctx,
  });

  return updated;
}

export async function approveReportService(
  actor: AuthUser,
  itemId: string,
  ctx: RequestContext,
) {
  const existing = await findDiagnosticItemWithOrder(itemId);
  if (!existing) {
    throw new AppError('Diagnostic item not found', 404, 'ITEM_NOT_FOUND');
  }
  resolveBranch(actor, existing.order.branchId);

  if (
    existing.sampleStatus === 'REJECTED' ||
    existing.sampleStatus !== 'PROCESSED' ||
    !existing.resultSummary
  ) {
    throw new AppError(
      'Report cannot be approved until sample is processed and results are entered',
      400,
      'REPORT_NOT_READY',
    );
  }

  const doctor = await prisma.doctor.findUnique({
    where: { userId: actor.userId },
    select: { id: true },
  });

  const updated = await updateDiagnosticItemRecord(
    itemId,
    existing.order.id,
    {
      approvedAt: new Date(),
      ...(doctor ? { approvedByDoctor: { connect: { id: doctor.id } } } : {}),
    },
    'APPROVED',
  );

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: existing.order.branchId,
    action: 'DIAGNOSTIC_REPORT_APPROVED',
    resourceType: 'DIAGNOSTIC_ORDER_ITEM',
    resourceId: itemId,
    ...ctx,
  });

  return updated;
}

export async function releaseReportService(
  actor: AuthUser,
  itemId: string,
  ctx: RequestContext,
) {
  const existing = await findDiagnosticItemWithOrder(itemId);
  if (!existing) {
    throw new AppError('Diagnostic item not found', 404, 'ITEM_NOT_FOUND');
  }
  resolveBranch(actor, existing.order.branchId);

  if (existing.sampleStatus === 'REJECTED' || !existing.approvedAt) {
    throw new AppError(
      'Only approved reports with valid samples may be released',
      400,
      'REPORT_NOT_APPROVED',
    );
  }

  const updated = await updateDiagnosticItemRecord(
    itemId,
    existing.order.id,
    {
      releasedAt: new Date(),
      releasedByUserId: actor.userId,
    },
    'RELEASED',
  );

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: existing.order.branchId,
    action: 'DIAGNOSTIC_REPORT_RELEASED',
    resourceType: 'DIAGNOSTIC_ORDER_ITEM',
    resourceId: itemId,
    ...ctx,
  });

  if (existing.order.patient.userId) {
    await dispatchNotification({
      recipientUserId: existing.order.patient.userId,
      branchId: existing.order.branchId,
      category: 'DIAGNOSTIC',
      title: 'Diagnostic Report Ready',
      message: `Your ${existing.test.name} report (${existing.order.orderNo}) has been released.`,
      resourceType: 'DIAGNOSTIC_ORDER_ITEM',
      resourceId: itemId,
      channel: 'EMAIL_SIMULATED',
    });
  }

  return updated;
}

export async function downloadReportFileService(
  actor: AuthUser,
  itemId: string,
) {
  const existing = await findDiagnosticItemWithOrder(itemId);
  if (!existing) {
    throw new AppError('Diagnostic item not found', 404, 'ITEM_NOT_FOUND');
  }

  if (actor.role === 'PATIENT') {
    if (existing.order.patient.userId !== actor.userId) {
      throw new AppError(
        'Patients may only download their own reports',
        403,
        'FORBIDDEN',
      );
    }
    if (!existing.releasedAt) {
      throw new AppError(
        'Report has not been released yet',
        403,
        'REPORT_NOT_RELEASED',
      );
    }
  } else {
    resolveBranch(actor, existing.order.branchId);
  }

  if (!existing.reportFileKey) {
    throw new AppError(
      'No attachment uploaded for this report',
      404,
      'REPORT_FILE_NOT_FOUND',
    );
  }

  const buffer = await reportStorage.readReport(existing.reportFileKey);
  return {
    buffer,
    fileName: existing.reportFileName ?? 'report.pdf',
    mimeType: existing.reportMimeType ?? 'application/pdf',
  };
}
