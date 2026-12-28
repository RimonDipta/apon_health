import type { Request, Response } from 'express';
import { AppError } from '../../utils/AppError.js';
import type { RequestContext } from '../auth/auth.service.js';
import type {
  AssignBranchesInput,
  AssignRoleInput,
  CreateUserInput,
  ListUsersQuery,
  UpdateStatusInput,
  UpdateUserInput,
} from './users.schema.js';
import {
  assignBranchesService,
  assignRoleService,
  createUserService,
  getScopedPatientIdentityService,
  listAuthorizedBranchesService,
  listUsersService,
  updateStatusService,
  updateUserService,
} from './users.service.js';

function getRequestContext(req: Request): RequestContext {
  return {
    ipAddress: req.ip,
    userAgent: req.header('user-agent'),
    requestId: req.requestId,
  };
}

function requireAuthenticatedActor(req: Request) {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }
  return req.user;
}

export async function listUsersController(
  req: Request,
  res: Response,
): Promise<void> {
  const actor = requireAuthenticatedActor(req);
  const query = (res.locals.validatedQuery ?? {}) as ListUsersQuery;
  const users = await listUsersService(actor, query);

  res.status(200).json({
    success: true,
    data: { users },
  });
}

export async function createUserController(
  req: Request,
  res: Response,
): Promise<void> {
  const actor = requireAuthenticatedActor(req);
  const input = req.body as CreateUserInput;
  const user = await createUserService(actor, input, getRequestContext(req));

  res.status(201).json({
    success: true,
    data: { user },
  });
}

export async function updateUserController(
  req: Request,
  res: Response,
): Promise<void> {
  const actor = requireAuthenticatedActor(req);
  const user = await updateUserService(
    actor,
    String(req.params.id),
    req.body as UpdateUserInput,
    getRequestContext(req),
  );

  res.status(200).json({
    success: true,
    data: { user },
  });
}

export async function assignRoleController(
  req: Request,
  res: Response,
): Promise<void> {
  const actor = requireAuthenticatedActor(req);
  const user = await assignRoleService(
    actor,
    String(req.params.id),
    req.body as AssignRoleInput,
    getRequestContext(req),
  );

  res.status(200).json({
    success: true,
    data: { user },
  });
}

export async function assignBranchesController(
  req: Request,
  res: Response,
): Promise<void> {
  const actor = requireAuthenticatedActor(req);
  const user = await assignBranchesService(
    actor,
    String(req.params.id),
    req.body as AssignBranchesInput,
    getRequestContext(req),
  );

  res.status(200).json({
    success: true,
    data: { user },
  });
}

export async function updateStatusController(
  req: Request,
  res: Response,
): Promise<void> {
  const actor = requireAuthenticatedActor(req);
  const user = await updateStatusService(
    actor,
    String(req.params.id),
    req.body as UpdateStatusInput,
    getRequestContext(req),
  );

  res.status(200).json({
    success: true,
    data: { user },
  });
}

export async function listBranchesController(
  req: Request,
  res: Response,
): Promise<void> {
  const actor = requireAuthenticatedActor(req);
  const branches = await listAuthorizedBranchesService(actor);

  res.status(200).json({
    success: true,
    data: { branches },
  });
}

export async function getScopedPatientController(
  req: Request,
  res: Response,
): Promise<void> {
  const actor = requireAuthenticatedActor(req);
  const patient = await getScopedPatientIdentityService(
    actor,
    String(req.params.patientId),
  );

  res.status(200).json({
    success: true,
    data: { patient },
  });
}
