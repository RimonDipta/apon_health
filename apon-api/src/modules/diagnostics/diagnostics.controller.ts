import type { Request, Response } from 'express';
import { AppError } from '../../utils/AppError.js';
import type { RequestContext } from '../auth/auth.service.js';
import type {
  CollectSampleInput,
  CreateDiagnosticOrderInput,
  CreateDiagnosticTestInput,
  EnterResultInput,
  ListDiagnosticOrdersQuery,
  RejectSampleInput,
} from './diagnostics.schema.js';
import {
  approveReportService,
  collectSampleService,
  createDiagnosticOrderService,
  createDiagnosticTestService,
  downloadReportFileService,
  enterResultService,
  listCatalogService,
  listDiagnosticOrdersService,
  rejectSampleService,
  releaseReportService,
} from './diagnostics.service.js';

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

export async function listCatalogController(req: Request, res: Response) {
  const branchId =
    typeof req.query.branchId === 'string' ? req.query.branchId : undefined;
  const tests = await listCatalogService(branchId);
  res.status(200).json({ success: true, data: { tests } });
}

export async function createDiagnosticTestController(
  req: Request,
  res: Response,
) {
  const test = await createDiagnosticTestService(
    getActor(req),
    req.body as CreateDiagnosticTestInput,
    getCtx(req),
  );
  res.status(201).json({ success: true, data: { test } });
}

export async function listDiagnosticOrdersController(
  req: Request,
  res: Response,
) {
  const orders = await listDiagnosticOrdersService(
    getActor(req),
    (res.locals.validatedQuery ?? {}) as ListDiagnosticOrdersQuery,
  );
  res.status(200).json({ success: true, data: { orders } });
}

export async function createDiagnosticOrderController(
  req: Request,
  res: Response,
) {
  const order = await createDiagnosticOrderService(
    getActor(req),
    req.body as CreateDiagnosticOrderInput,
    getCtx(req),
  );
  res.status(201).json({ success: true, data: { order } });
}

export async function collectSampleController(req: Request, res: Response) {
  const item = await collectSampleService(
    getActor(req),
    String(req.params.itemId),
    req.body as CollectSampleInput,
    getCtx(req),
  );
  res.status(200).json({ success: true, data: { item } });
}

export async function rejectSampleController(req: Request, res: Response) {
  const item = await rejectSampleService(
    getActor(req),
    String(req.params.itemId),
    req.body as RejectSampleInput,
    getCtx(req),
  );
  res.status(200).json({ success: true, data: { item } });
}

export async function enterResultController(req: Request, res: Response) {
  const item = await enterResultService(
    getActor(req),
    String(req.params.itemId),
    req.body as EnterResultInput,
    getCtx(req),
  );
  res.status(200).json({ success: true, data: { item } });
}

export async function approveReportController(req: Request, res: Response) {
  const item = await approveReportService(
    getActor(req),
    String(req.params.itemId),
    getCtx(req),
  );
  res.status(200).json({ success: true, data: { item } });
}

export async function releaseReportController(req: Request, res: Response) {
  const item = await releaseReportService(
    getActor(req),
    String(req.params.itemId),
    getCtx(req),
  );
  res.status(200).json({ success: true, data: { item } });
}

export async function downloadReportController(req: Request, res: Response) {
  const file = await downloadReportFileService(
    getActor(req),
    String(req.params.itemId),
  );
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${file.fileName}"`,
  );
  res.status(200).send(file.buffer);
}
