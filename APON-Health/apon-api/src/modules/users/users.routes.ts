import { Router } from 'express';
import { requireAuth, requirePermissions } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import {
  assignBranchesController,
  assignRoleController,
  createUserController,
  getScopedPatientController,
  listBranchesController,
  listUsersController,
  updateStatusController,
  updateUserController,
} from './users.controller.js';
import {
  assignBranchesSchema,
  assignRoleSchema,
  createUserSchema,
  listUsersQuerySchema,
  patientIdParamsSchema,
  updateStatusSchema,
  updateUserSchema,
  userIdParamsSchema,
} from './users.schema.js';

export const usersRouter = Router();

usersRouter.use(requireAuth);

usersRouter.get(
  '/branches',
  requirePermissions('branches:read'),
  listBranchesController,
);

usersRouter.get(
  '/patients/:patientId',
  validateRequest({ params: patientIdParamsSchema }),
  getScopedPatientController,
);

usersRouter.get(
  '/',
  requirePermissions('users:read'),
  validateRequest({ query: listUsersQuerySchema }),
  listUsersController,
);

usersRouter.post(
  '/',
  requirePermissions('users:create'),
  validateRequest({ body: createUserSchema }),
  createUserController,
);

usersRouter.patch(
  '/:id',
  requirePermissions('users:update'),
  validateRequest({ params: userIdParamsSchema, body: updateUserSchema }),
  updateUserController,
);

usersRouter.patch(
  '/:id/role',
  requirePermissions('users:assign_role'),
  validateRequest({ params: userIdParamsSchema, body: assignRoleSchema }),
  assignRoleController,
);

usersRouter.put(
  '/:id/branches',
  requirePermissions('users:assign_branch'),
  validateRequest({ params: userIdParamsSchema, body: assignBranchesSchema }),
  assignBranchesController,
);

usersRouter.patch(
  '/:id/status',
  requirePermissions('users:manage_status'),
  validateRequest({ params: userIdParamsSchema, body: updateStatusSchema }),
  updateStatusController,
);
