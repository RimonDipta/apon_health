import { Router } from 'express';
import { requireAuth, requireRoles } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import {
  callNextQueueController,
  checkInQueueController,
  completeQueueController,
  listQueueController,
  recallQueueController,
  requeueSkippedController,
  skipQueueController,
  startQueueController,
} from './queue.controller.js';
import {
  callNextQueueSchema,
  checkInQueueSchema,
  listQueueQuerySchema,
  queueIdParamSchema,
} from './queue.schema.js';

export const queueRouter = Router();
queueRouter.use(requireAuth);

queueRouter.get(
  '/',
  validateRequest({ query: listQueueQuerySchema }),
  listQueueController,
);

queueRouter.post(
  '/check-in',
  requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN', 'RECEPTIONIST'),
  validateRequest({ body: checkInQueueSchema }),
  checkInQueueController,
);

queueRouter.post(
  '/call-next',
  requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN', 'RECEPTIONIST', 'DOCTOR'),
  validateRequest({ body: callNextQueueSchema }),
  callNextQueueController,
);

queueRouter.post(
  '/:id/recall',
  requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN', 'RECEPTIONIST', 'DOCTOR'),
  validateRequest({ params: queueIdParamSchema }),
  recallQueueController,
);

queueRouter.post(
  '/:id/skip',
  requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN', 'RECEPTIONIST', 'DOCTOR'),
  validateRequest({ params: queueIdParamSchema }),
  skipQueueController,
);

queueRouter.post(
  '/:id/start',
  requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN', 'DOCTOR'),
  validateRequest({ params: queueIdParamSchema }),
  startQueueController,
);

queueRouter.post(
  '/:id/complete',
  requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN', 'DOCTOR'),
  validateRequest({ params: queueIdParamSchema }),
  completeQueueController,
);

queueRouter.post(
  '/:id/requeue',
  requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN', 'RECEPTIONIST'),
  validateRequest({ params: queueIdParamSchema }),
  requeueSkippedController,
);
