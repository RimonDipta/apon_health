import { Router } from 'express';
import { requireAuth, requireRoles } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import {
  approveReportController,
  collectSampleController,
  createDiagnosticOrderController,
  createDiagnosticTestController,
  downloadReportController,
  enterResultController,
  listCatalogController,
  listDiagnosticOrdersController,
  rejectSampleController,
  releaseReportController,
} from './diagnostics.controller.js';
import {
  collectSampleSchema,
  createDiagnosticOrderSchema,
  createDiagnosticTestSchema,
  enterResultSchema,
  itemIdParamSchema,
  listDiagnosticOrdersQuerySchema,
  rejectSampleSchema,
} from './diagnostics.schema.js';

export const diagnosticsRouter = Router();
diagnosticsRouter.use(requireAuth);

diagnosticsRouter.get('/catalog', listCatalogController);

diagnosticsRouter.post(
  '/catalog',
  requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN'),
  validateRequest({ body: createDiagnosticTestSchema }),
  createDiagnosticTestController,
);

diagnosticsRouter.get(
  '/orders',
  validateRequest({ query: listDiagnosticOrdersQuerySchema }),
  listDiagnosticOrdersController,
);

diagnosticsRouter.post(
  '/orders',
  requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN', 'DOCTOR', 'RECEPTIONIST'),
  validateRequest({ body: createDiagnosticOrderSchema }),
  createDiagnosticOrderController,
);

diagnosticsRouter.post(
  '/items/:itemId/collect',
  requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN', 'LAB_TECHNICIAN'),
  validateRequest({ params: itemIdParamSchema, body: collectSampleSchema }),
  collectSampleController,
);

diagnosticsRouter.post(
  '/items/:itemId/reject',
  requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN', 'LAB_TECHNICIAN'),
  validateRequest({ params: itemIdParamSchema, body: rejectSampleSchema }),
  rejectSampleController,
);

diagnosticsRouter.post(
  '/items/:itemId/result',
  requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN', 'LAB_TECHNICIAN'),
  validateRequest({ params: itemIdParamSchema, body: enterResultSchema }),
  enterResultController,
);

diagnosticsRouter.post(
  '/items/:itemId/approve',
  requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN', 'DOCTOR'),
  validateRequest({ params: itemIdParamSchema }),
  approveReportController,
);

diagnosticsRouter.post(
  '/items/:itemId/release',
  requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN', 'LAB_TECHNICIAN', 'RECEPTIONIST'),
  validateRequest({ params: itemIdParamSchema }),
  releaseReportController,
);

diagnosticsRouter.get(
  '/items/:itemId/report-download',
  validateRequest({ params: itemIdParamSchema }),
  downloadReportController,
);
