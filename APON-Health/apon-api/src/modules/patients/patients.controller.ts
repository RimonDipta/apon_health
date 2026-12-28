import type { Request, Response } from 'express';
import { AppError } from '../../utils/AppError.js';
import type { RequestContext } from '../auth/auth.service.js';
import type {
  LinkBranchInput,
  RegisterPatientInput,
  SearchPatientsQuery,
  UpdatePatientInput,
} from './patients.schema.js';
import {
  getPatientByIdService,
  linkPatientBranchService,
  listPatientsService,
  registerPatientService,
  updatePatientService,
} from './patients.service.js';

function getRequestContext(req: Request): RequestContext {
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

export async function listPatientsController(
  req: Request,
  res: Response,
): Promise<void> {
  const actor = getActor(req);
  const query = (res.locals.validatedQuery ?? {}) as SearchPatientsQuery;
  const result = await listPatientsService(actor, query);

  res.status(200).json({
    success: true,
    data: result,
  });
}

export async function getPatientController(
  req: Request,
  res: Response,
): Promise<void> {
  const actor = getActor(req);
  const patient = await getPatientByIdService(actor, String(req.params.id));

  res.status(200).json({
    success: true,
    data: { patient },
  });
}

export async function registerPatientController(
  req: Request,
  res: Response,
): Promise<void> {
  const actor = getActor(req);
  const patient = await registerPatientService(
    actor,
    req.body as RegisterPatientInput,
    getRequestContext(req),
  );

  res.status(201).json({
    success: true,
    data: { patient },
  });
}

export async function updatePatientController(
  req: Request,
  res: Response,
): Promise<void> {
  const actor = getActor(req);
  const patient = await updatePatientService(
    actor,
    String(req.params.id),
    req.body as UpdatePatientInput,
    getRequestContext(req),
  );

  res.status(200).json({
    success: true,
    data: { patient },
  });
}

export async function linkPatientBranchController(
  req: Request,
  res: Response,
): Promise<void> {
  const actor = getActor(req);
  const patient = await linkPatientBranchService(
    actor,
    String(req.params.id),
    req.body as LinkBranchInput,
    getRequestContext(req),
  );

  res.status(200).json({
    success: true,
    data: { patient },
  });
}
