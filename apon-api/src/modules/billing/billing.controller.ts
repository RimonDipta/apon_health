import type { Request, Response } from 'express';
import { AppError } from '../../utils/AppError.js';
import type { RequestContext } from '../auth/auth.service.js';
import type {
  CreateInvoiceInput,
  CreateRefundInput,
  ListInvoicesQuery,
  PostPaymentInput,
} from './billing.schema.js';
import {
  createInvoiceService,
  createRefundService,
  getInvoiceDetailService,
  listInvoicesService,
  postPaymentService,
} from './billing.service.js';

function getCtx(req: Request): RequestContext {
  return {
    ipAddress: req.ip,
    userAgent: req.header('user-agent'),
    requestId: req.requestId,
  };
}

function getActor(req: Request) {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }
  return req.user;
}

export async function listInvoicesController(req: Request, res: Response) {
  const invoices = await listInvoicesService(
    getActor(req),
    (res.locals.validatedQuery ?? {}) as ListInvoicesQuery,
  );
  res.status(200).json({ success: true, data: { invoices } });
}

export async function getInvoiceController(req: Request, res: Response) {
  const invoice = await getInvoiceDetailService(
    getActor(req),
    String(req.params.id),
  );
  res.status(200).json({ success: true, data: { invoice } });
}

export async function createInvoiceController(req: Request, res: Response) {
  const invoice = await createInvoiceService(
    getActor(req),
    req.body as CreateInvoiceInput,
    getCtx(req),
  );
  res.status(201).json({ success: true, data: { invoice } });
}

export async function postPaymentController(req: Request, res: Response) {
  const result = await postPaymentService(
    getActor(req),
    String(req.params.id),
    req.body as PostPaymentInput,
    getCtx(req),
  );
  res
    .status(result.idempotentReplay ? 200 : 201)
    .json({ success: true, data: result });
}

export async function createRefundController(req: Request, res: Response) {
  const result = await createRefundService(
    getActor(req),
    String(req.params.id),
    req.body as CreateRefundInput,
    getCtx(req),
  );
  res.status(201).json({ success: true, data: result });
}
