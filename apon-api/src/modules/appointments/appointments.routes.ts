import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import {
  bookAppointmentController,
  cancelAppointmentController,
  getAppointmentController,
  listAppointmentsController,
  rescheduleAppointmentController,
  transitionStatusController,
} from './appointments.controller.js';
import {
  appointmentIdParamSchema,
  bookAppointmentSchema,
  cancelAppointmentSchema,
  listAppointmentsQuerySchema,
  rescheduleAppointmentSchema,
  transitionAppointmentStatusSchema,
} from './appointments.schema.js';

export const appointmentsRouter = Router();
appointmentsRouter.use(requireAuth);

appointmentsRouter.get(
  '/',
  validateRequest({ query: listAppointmentsQuerySchema }),
  listAppointmentsController,
);

appointmentsRouter.get(
  '/:id',
  validateRequest({ params: appointmentIdParamSchema }),
  getAppointmentController,
);

appointmentsRouter.post(
  '/',
  validateRequest({ body: bookAppointmentSchema }),
  bookAppointmentController,
);

appointmentsRouter.patch(
  '/:id/status',
  validateRequest({
    params: appointmentIdParamSchema,
    body: transitionAppointmentStatusSchema,
  }),
  transitionStatusController,
);

appointmentsRouter.post(
  '/:id/cancel',
  validateRequest({
    params: appointmentIdParamSchema,
    body: cancelAppointmentSchema,
  }),
  cancelAppointmentController,
);

appointmentsRouter.post(
  '/:id/reschedule',
  validateRequest({
    params: appointmentIdParamSchema,
    body: rescheduleAppointmentSchema,
  }),
  rescheduleAppointmentController,
);
