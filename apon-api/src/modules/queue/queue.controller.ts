import type { Request, Response } from 'express';
import { AppError } from '../../utils/AppError.js';
import type { RequestContext } from '../auth/auth.service.js';
import type {
  CallNextQueueInput,
  CheckInQueueInput,
  ListQueueQuery,
} from './queue.schema.js';
import {
  callNextQueueService,
  checkInQueueService,
  completeQueueService,
  listQueueService,
  recallQueueService,
  requeueSkippedService,
  skipQueueService,
  startConsultationQueueService,
} from './queue.service.js';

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

export async function listQueueController(req: Request, res: Response) {
  const data = await listQueueService(
    getActor(req),
    (res.locals.validatedQuery ?? {}) as ListQueueQuery,
  );
  res.status(200).json({ success: true, data });
}

export async function checkInQueueController(req: Request, res: Response) {
  const entry = await checkInQueueService(
    getActor(req),
    req.body as CheckInQueueInput,
    getCtx(req),
  );
  res.status(201).json({ success: true, data: { entry } });
}

export async function callNextQueueController(req: Request, res: Response) {
  const entry = await callNextQueueService(
    getActor(req),
    req.body as CallNextQueueInput,
    getCtx(req),
  );
  res.status(200).json({ success: true, data: { entry } });
}

export async function recallQueueController(req: Request, res: Response) {
  const entry = await recallQueueService(
    getActor(req),
    String(req.params.id),
    getCtx(req),
  );
  res.status(200).json({ success: true, data: { entry } });
}

export async function skipQueueController(req: Request, res: Response) {
  const entry = await skipQueueService(
    getActor(req),
    String(req.params.id),
    getCtx(req),
  );
  res.status(200).json({ success: true, data: { entry } });
}

export async function startQueueController(req: Request, res: Response) {
  const entry = await startConsultationQueueService(
    getActor(req),
    String(req.params.id),
    getCtx(req),
  );
  res.status(200).json({ success: true, data: { entry } });
}

export async function completeQueueController(req: Request, res: Response) {
  const entry = await completeQueueService(
    getActor(req),
    String(req.params.id),
    getCtx(req),
  );
  res.status(200).json({ success: true, data: { entry } });
}

export async function requeueSkippedController(req: Request, res: Response) {
  const entry = await requeueSkippedService(
    getActor(req),
    String(req.params.id),
    getCtx(req),
  );
  res.status(200).json({ success: true, data: { entry } });
}
