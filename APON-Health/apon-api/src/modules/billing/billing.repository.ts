import type { InvoiceStatus, PaymentMethod, Prisma } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { AppError } from '../../utils/AppError.js';
import { fromPaisa, toPaisa } from '../../utils/money.js';

const INVOICE_INCLUDE = {
  branch: { select: { id: true, code: true, name: true } },
  patient: { select: { id: true, mrn: true, fullName: true, userId: true } },
  items: true,
  payments: { orderBy: { paidAt: 'desc' as const } },
  refunds: { orderBy: { processedAt: 'desc' as const } },
} as const;

export async function findInvoices(params: {
  branchIds?: string[];
  patientId?: string;
  status?: InvoiceStatus;
}) {
  return prisma.invoice.findMany({
    where: {
      ...(params.branchIds ? { branchId: { in: params.branchIds } } : {}),
      ...(params.patientId ? { patientId: params.patientId } : {}),
      ...(params.status ? { status: params.status } : {}),
    },
    include: INVOICE_INCLUDE,
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
}

export async function findInvoiceById(id: string) {
  return prisma.invoice.findUnique({
    where: { id },
    include: INVOICE_INCLUDE,
  });
}

export async function findPaymentByIdempotencyKey(idempotencyKey: string) {
  return prisma.payment.findUnique({
    where: { idempotencyKey },
  });
}

export async function createInvoiceTransaction(params: {
  branchId: string;
  branchCode: string;
  patientId: string;
  appointmentId: string | null;
  diagnosticOrderId: string | null;
  subtotalAmount: string;
  discountAmount: string;
  taxAmount: string;
  totalAmount: string;
  createdByUserId: string;
  items: Array<{
    itemType: string;
    referenceId: string | null;
    description: string;
    quantity: number;
    unitPrice: string;
    lineTotal: string;
  }>;
}) {
  return prisma.$transaction(async (tx) => {
    const count = await tx.invoice.count({
      where: { branchId: params.branchId },
    });
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const invoiceNo = `INV-${params.branchCode}-${dateStamp}-${String(count + 1).padStart(4, '0')}`;

    return tx.invoice.create({
      data: {
        invoiceNo,
        branchId: params.branchId,
        patientId: params.patientId,
        appointmentId: params.appointmentId,
        diagnosticOrderId: params.diagnosticOrderId,
        status: 'ISSUED',
        currency: 'BDT',
        subtotalAmount: params.subtotalAmount,
        discountAmount: params.discountAmount,
        taxAmount: params.taxAmount,
        totalAmount: params.totalAmount,
        issuedAt: new Date(),
        createdByUserId: params.createdByUserId,
        items: {
          create: params.items,
        },
      },
      include: INVOICE_INCLUDE,
    });
  });
}

export async function postPaymentTransaction(params: {
  invoiceId: string;
  amountPaisa: number;
  method: PaymentMethod;
  transactionRef: string | null;
  idempotencyKey: string | null;
  receivedByUserId: string;
}) {
  return prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({
      where: { id: params.invoiceId },
      include: { branch: { select: { code: true } } },
    });

    if (!invoice) {
      throw new AppError('Invoice not found', 404, 'INVOICE_NOT_FOUND');
    }

    if (invoice.status === 'VOID' || invoice.status === 'REFUNDED') {
      throw new AppError(
        `Cannot post payment to ${invoice.status} invoice`,
        400,
        'INVALID_INVOICE_STATUS',
      );
    }

    const totalPaisa = toPaisa(invoice.totalAmount.toString());
    const paidPaisa = toPaisa(invoice.paidAmount.toString());
    const outstandingPaisa = totalPaisa - paidPaisa;

    if (params.amountPaisa > outstandingPaisa) {
      throw new AppError(
        `Payment exceeds outstanding balance of BDT ${fromPaisa(outstandingPaisa)}`,
        400,
        'PAYMENT_EXCEEDS_BALANCE',
      );
    }

    const newPaidPaisa = paidPaisa + params.amountPaisa;
    const newStatus: InvoiceStatus =
      newPaidPaisa >= totalPaisa ? 'PAID' : 'PARTIALLY_PAID';

    const paymentCount = await tx.payment.count({
      where: { branchId: invoice.branchId },
    });
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const paymentNo = `PAY-${invoice.branch.code}-${dateStamp}-${String(paymentCount + 1).padStart(4, '0')}`;

    const payment = await tx.payment.create({
      data: {
        paymentNo,
        invoiceId: invoice.id,
        branchId: invoice.branchId,
        amount: fromPaisa(params.amountPaisa),
        method: params.method,
        status: 'COMPLETED',
        transactionRef: params.transactionRef,
        idempotencyKey: params.idempotencyKey,
        receivedByUserId: params.receivedByUserId,
      },
    });

    const updatedInvoice = await tx.invoice.update({
      where: { id: invoice.id },
      data: {
        paidAmount: fromPaisa(newPaidPaisa),
        status: newStatus,
      },
      include: INVOICE_INCLUDE,
    });

    return { payment, invoice: updatedInvoice };
  });
}

export async function createRefundTransaction(params: {
  invoiceId: string;
  paymentId: string | null;
  amountPaisa: number;
  reason: string;
  processedByUserId: string;
}) {
  return prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({
      where: { id: params.invoiceId },
      include: { branch: { select: { code: true } } },
    });

    if (!invoice) {
      throw new AppError('Invoice not found', 404, 'INVOICE_NOT_FOUND');
    }

    const paidPaisa = toPaisa(invoice.paidAmount.toString());
    const refundedPaisa = toPaisa(invoice.refundedAmount.toString());
    const refundablePaisa = paidPaisa - refundedPaisa;

    if (params.amountPaisa > refundablePaisa) {
      throw new AppError(
        `Refund exceeds eligible paid amount of BDT ${fromPaisa(refundablePaisa)}`,
        400,
        'REFUND_EXCEEDS_PAID_AMOUNT',
      );
    }

    const newRefundedPaisa = refundedPaisa + params.amountPaisa;
    const refundCount = await tx.refund.count({
      where: { branchId: invoice.branchId },
    });
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const refundNo = `RFD-${invoice.branch.code}-${dateStamp}-${String(refundCount + 1).padStart(4, '0')}`;

    const refund = await tx.refund.create({
      data: {
        refundNo,
        invoiceId: invoice.id,
        paymentId: params.paymentId,
        branchId: invoice.branchId,
        amount: fromPaisa(params.amountPaisa),
        reason: params.reason,
        status: 'PROCESSED',
        processedByUserId: params.processedByUserId,
      },
    });

    const newStatus: InvoiceStatus =
      newRefundedPaisa >= paidPaisa ? 'REFUNDED' : invoice.status;

    const updatedInvoice = await tx.invoice.update({
      where: { id: invoice.id },
      data: {
        refundedAmount: fromPaisa(newRefundedPaisa),
        status: newStatus,
      } satisfies Prisma.InvoiceUpdateInput,
      include: INVOICE_INCLUDE,
    });

    return { refund, invoice: updatedInvoice };
  });
}
