import { z } from 'zod';

export const invoiceIdParamSchema = z.object({
  id: z.string().uuid('Valid invoice UUID is required'),
});

export const listInvoicesQuerySchema = z.object({
  branchId: z.string().uuid().optional(),
  patientId: z.string().uuid().optional(),
  status: z
    .enum(['DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'VOID', 'REFUNDED'])
    .optional(),
});

export const createInvoiceSchema = z.object({
  branchId: z.string().uuid().optional(),
  patientId: z.string().uuid(),
  appointmentId: z.string().uuid().optional(),
  diagnosticOrderId: z.string().uuid().optional(),
  discountAmount: z.coerce.number().nonnegative().default(0),
  taxPercent: z.coerce.number().min(0).max(50).default(0),
  items: z
    .array(
      z.object({
        itemType: z.enum(['CONSULTATION', 'DIAGNOSTIC', 'SERVICE']),
        referenceId: z.string().uuid().optional(),
        description: z.string().trim().min(2).max(240),
        quantity: z.coerce.number().int().min(1).max(100).default(1),
        unitPrice: z.coerce.number().nonnegative(),
      }),
    )
    .min(1, 'At least one invoice item is required'),
});

export const postPaymentSchema = z.object({
  amount: z.coerce.number().positive('Payment amount must be positive'),
  method: z.enum(['CASH', 'CARD', 'MOBILE_BANKING', 'BANK_TRANSFER']),
  transactionRef: z.string().trim().max(120).optional(),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
});

export const createRefundSchema = z.object({
  paymentId: z.string().uuid().optional(),
  amount: z.coerce.number().positive('Refund amount must be positive'),
  reason: z.string().trim().min(3).max(320),
});

export type ListInvoicesQuery = z.infer<typeof listInvoicesQuerySchema>;
export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type PostPaymentInput = z.infer<typeof postPaymentSchema>;
export type CreateRefundInput = z.infer<typeof createRefundSchema>;
