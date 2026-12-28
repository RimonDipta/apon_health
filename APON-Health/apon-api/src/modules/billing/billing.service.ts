import type { InvoiceStatus, PaymentMethod } from '@prisma/client';
import { prisma } from '../../config/database.js';
import type { AuthUser } from '../../types/auth.types.js';
import { AppError } from '../../utils/AppError.js';
import { fromPaisa, toPaisa } from '../../utils/money.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import type { RequestContext } from '../auth/auth.service.js';
import { findPatientByUserId } from '../patients/patients.repository.js';
import {
  createInvoiceTransaction,
  createRefundTransaction,
  findInvoiceById,
  findInvoices,
  findPaymentByIdempotencyKey,
  postPaymentTransaction,
} from './billing.repository.js';
import type {
  CreateInvoiceInput,
  CreateRefundInput,
  ListInvoicesQuery,
  PostPaymentInput,
} from './billing.schema.js';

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

export async function listInvoicesService(
  actor: AuthUser,
  query: ListInvoicesQuery,
) {
  if (actor.role === 'PATIENT') {
    const selfPatient = await findPatientByUserId(actor.userId);
    if (!selfPatient) return [];
    return findInvoices({
      patientId: selfPatient.id,
      status: query.status as InvoiceStatus | undefined,
    });
  }

  const branchIds =
    actor.role === 'SUPER_ADMIN'
      ? query.branchId
        ? [query.branchId]
        : undefined
      : [resolveBranch(actor, query.branchId)];

  return findInvoices({
    branchIds,
    patientId: query.patientId,
    status: query.status as InvoiceStatus | undefined,
  });
}

export async function getInvoiceDetailService(actor: AuthUser, id: string) {
  const invoice = await findInvoiceById(id);
  if (!invoice) {
    throw new AppError('Invoice not found', 404, 'INVOICE_NOT_FOUND');
  }

  if (actor.role === 'PATIENT') {
    if (invoice.patient.userId !== actor.userId) {
      throw new AppError(
        'Patients may only view their own invoices',
        403,
        'FORBIDDEN',
      );
    }
  } else {
    resolveBranch(actor, invoice.branchId);
  }

  return invoice;
}

export async function createInvoiceService(
  actor: AuthUser,
  input: CreateInvoiceInput,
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

  let subtotalPaisa = 0;
  const computedItems = input.items.map((item) => {
    const unitPaisa = toPaisa(item.unitPrice);
    const linePaisa = unitPaisa * item.quantity;
    subtotalPaisa += linePaisa;
    return {
      itemType: item.itemType,
      referenceId: item.referenceId ?? null,
      description: item.description,
      quantity: item.quantity,
      unitPrice: fromPaisa(unitPaisa),
      lineTotal: fromPaisa(linePaisa),
    };
  });

  const discountPaisa = toPaisa(input.discountAmount);
  if (discountPaisa > subtotalPaisa) {
    throw new AppError(
      'Discount cannot exceed subtotal',
      400,
      'INVALID_DISCOUNT',
    );
  }

  const taxablePaisa = subtotalPaisa - discountPaisa;
  const taxPaisa = Math.round((taxablePaisa * input.taxPercent) / 100);
  const totalPaisa = taxablePaisa + taxPaisa;

  const invoice = await createInvoiceTransaction({
    branchId,
    branchCode: branch.code,
    patientId: input.patientId,
    appointmentId: input.appointmentId ?? null,
    diagnosticOrderId: input.diagnosticOrderId ?? null,
    subtotalAmount: fromPaisa(subtotalPaisa),
    discountAmount: fromPaisa(discountPaisa),
    taxAmount: fromPaisa(taxPaisa),
    totalAmount: fromPaisa(totalPaisa),
    createdByUserId: actor.userId,
    items: computedItems,
  });

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId,
    action: 'INVOICE_CREATED',
    resourceType: 'INVOICE',
    resourceId: invoice.id,
    metadata: { invoiceNo: invoice.invoiceNo, totalAmount: invoice.totalAmount },
    ...ctx,
  });

  return invoice;
}

export async function postPaymentService(
  actor: AuthUser,
  invoiceId: string,
  input: PostPaymentInput,
  ctx: RequestContext,
) {
  const existingInvoice = await getInvoiceDetailService(actor, invoiceId);

  if (input.idempotencyKey) {
    const existingPayment = await findPaymentByIdempotencyKey(
      input.idempotencyKey,
    );
    if (existingPayment) {
      return {
        payment: existingPayment,
        invoice: existingInvoice,
        idempotentReplay: true,
      };
    }
  }

  const amountPaisa = toPaisa(input.amount);
  const result = await postPaymentTransaction({
    invoiceId,
    amountPaisa,
    method: input.method as PaymentMethod,
    transactionRef: input.transactionRef ?? null,
    idempotencyKey: input.idempotencyKey ?? null,
    receivedByUserId: actor.userId,
  });

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: existingInvoice.branchId,
    action: 'PAYMENT_POSTED',
    resourceType: 'PAYMENT',
    resourceId: result.payment.id,
    metadata: {
      invoiceNo: existingInvoice.invoiceNo,
      amount: result.payment.amount,
      method: input.method,
    },
    ...ctx,
  });

  return { ...result, idempotentReplay: false };
}

export async function createRefundService(
  actor: AuthUser,
  invoiceId: string,
  input: CreateRefundInput,
  ctx: RequestContext,
) {
  const existingInvoice = await getInvoiceDetailService(actor, invoiceId);
  const amountPaisa = toPaisa(input.amount);

  const result = await createRefundTransaction({
    invoiceId,
    paymentId: input.paymentId ?? null,
    amountPaisa,
    reason: input.reason,
    processedByUserId: actor.userId,
  });

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: existingInvoice.branchId,
    action: 'REFUND_APPROVED',
    resourceType: 'REFUND',
    resourceId: result.refund.id,
    metadata: {
      invoiceNo: existingInvoice.invoiceNo,
      amount: result.refund.amount,
      reason: input.reason,
    },
    ...ctx,
  });

  return result;
}
