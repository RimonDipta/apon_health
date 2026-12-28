import { Router } from 'express';
import { requireAuth, requireRoles } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import {
  createInvoiceController,
  createRefundController,
  getInvoiceController,
  listInvoicesController,
  postPaymentController,
} from './billing.controller.js';
import {
  createInvoiceSchema,
  createRefundSchema,
  invoiceIdParamSchema,
  listInvoicesQuerySchema,
  postPaymentSchema,
} from './billing.schema.js';

export const billingRouter = Router();
billingRouter.use(requireAuth);

billingRouter.get(
  '/invoices',
  validateRequest({ query: listInvoicesQuerySchema }),
  listInvoicesController,
);

billingRouter.get(
  '/invoices/:id',
  validateRequest({ params: invoiceIdParamSchema }),
  getInvoiceController,
);

billingRouter.post(
  '/invoices',
  requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN', 'RECEPTIONIST'),
  validateRequest({ body: createInvoiceSchema }),
  createInvoiceController,
);

billingRouter.post(
  '/invoices/:id/payments',
  requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN', 'RECEPTIONIST'),
  validateRequest({ params: invoiceIdParamSchema, body: postPaymentSchema }),
  postPaymentController,
);

billingRouter.post(
  '/invoices/:id/refunds',
  requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN'),
  validateRequest({ params: invoiceIdParamSchema, body: createRefundSchema }),
  createRefundController,
);
