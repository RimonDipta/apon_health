import { Router } from 'express';
import { requireAuth, requirePermissions } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import {
  getPatientController,
  linkPatientBranchController,
  listPatientsController,
  registerPatientController,
  updatePatientController,
} from './patients.controller.js';
import {
  linkBranchSchema,
  patientIdParamSchema,
  registerPatientSchema,
  searchPatientsQuerySchema,
  updatePatientSchema,
} from './patients.schema.js';

export const patientsRouter = Router();

patientsRouter.use(requireAuth);

patientsRouter.get(
  '/',
  validateRequest({ query: searchPatientsQuerySchema }),
  listPatientsController,
);

patientsRouter.get(
  '/:id',
  validateRequest({ params: patientIdParamSchema }),
  getPatientController,
);

patientsRouter.post(
  '/',
  requirePermissions('patients:create'),
  validateRequest({ body: registerPatientSchema }),
  registerPatientController,
);

patientsRouter.patch(
  '/:id',
  requirePermissions('patients:update'),
  validateRequest({ params: patientIdParamSchema, body: updatePatientSchema }),
  updatePatientController,
);

patientsRouter.post(
  '/:id/link-branch',
  requirePermissions('patients:create'),
  validateRequest({ params: patientIdParamSchema, body: linkBranchSchema }),
  linkPatientBranchController,
);
