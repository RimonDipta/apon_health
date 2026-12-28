import { Router } from 'express';
import {
  requireAnyPermission,
  requireAuth,
  requirePermissions,
} from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import {
  addDoctorScheduleController,
  addScheduleExceptionController,
  createDoctorController,
  getDoctorController,
  getDoctorSlotsController,
  listDoctorsController,
  updateDoctorController,
} from './doctors.controller.js';
import {
  createDoctorScheduleSchema,
  createDoctorSchema,
  createScheduleExceptionSchema,
  doctorIdParamSchema,
  doctorSlotsQuerySchema,
  listDoctorsQuerySchema,
  updateDoctorSchema,
} from './doctors.schema.js';

export const doctorsRouter = Router();
doctorsRouter.use(requireAuth);

doctorsRouter.get(
  '/',
  validateRequest({ query: listDoctorsQuerySchema }),
  listDoctorsController,
);

doctorsRouter.get(
  '/:id',
  validateRequest({ params: doctorIdParamSchema }),
  getDoctorController,
);

doctorsRouter.get(
  '/:id/slots',
  validateRequest({ params: doctorIdParamSchema, query: doctorSlotsQuerySchema }),
  getDoctorSlotsController,
);

doctorsRouter.post(
  '/',
  requirePermissions('schedules:manage_branch'),
  validateRequest({ body: createDoctorSchema }),
  createDoctorController,
);

doctorsRouter.patch(
  '/:id',
  requirePermissions('schedules:manage_branch'),
  validateRequest({ params: doctorIdParamSchema, body: updateDoctorSchema }),
  updateDoctorController,
);

doctorsRouter.post(
  '/:id/schedules',
  requirePermissions('schedules:manage_branch'),
  validateRequest({
    params: doctorIdParamSchema,
    body: createDoctorScheduleSchema,
  }),
  addDoctorScheduleController,
);

doctorsRouter.post(
  '/:id/exceptions',
  requireAnyPermission('schedules:manage_own', 'schedules:manage_branch'),
  validateRequest({
    params: doctorIdParamSchema,
    body: createScheduleExceptionSchema,
  }),
  addScheduleExceptionController,
);
