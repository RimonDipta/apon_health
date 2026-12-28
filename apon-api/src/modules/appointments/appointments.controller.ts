import type { Request, Response } from 'express';
import { AppError } from '../../utils/AppError.js';
import type { RequestContext } from '../auth/auth.service.js';
import type {
  BookAppointmentInput,
  CancelAppointmentInput,
  ListAppointmentsQuery,
  RescheduleAppointmentInput,
  TransitionAppointmentStatusInput,
} from './appointments.schema.js';
import {
  bookAppointmentService,
  cancelAppointmentService,
  getAppointmentDetailService,
  listAppointmentsService,
  rescheduleAppointmentService,
  transitionAppointmentStatusService,
} from './appointments.service.js';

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

export async function listAppointmentsController(req: Request, res: Response) {
  const actor = getActor(req);
  const query = (res.locals.validatedQuery ?? {}) as ListAppointmentsQuery;
  const data = await listAppointmentsService(actor, query);
  res.status(200).json({ success: true, data });
}

export async function getAppointmentController(req: Request, res: Response) {
  const actor = getActor(req);
  const appointment = await getAppointmentDetailService(
    actor,
    String(req.params.id),
  );
  res.status(200).json({ success: true, data: { appointment } });
}

export async function bookAppointmentController(req: Request, res: Response) {
  const actor = getActor(req);
  const appointment = await bookAppointmentService(
    actor,
    req.body as BookAppointmentInput,
    getRequestContext(req),
  );
  res.status(201).json({ success: true, data: { appointment } });
}

export async function transitionStatusController(req: Request, res: Response) {
  const actor = getActor(req);
  const appointment = await transitionAppointmentStatusService(
    actor,
    String(req.params.id),
    req.body as TransitionAppointmentStatusInput,
    getRequestContext(req),
  );
  res.status(200).json({ success: true, data: { appointment } });
}

export async function cancelAppointmentController(req: Request, res: Response) {
  const actor = getActor(req);
  const appointment = await cancelAppointmentService(
    actor,
    String(req.params.id),
    req.body as CancelAppointmentInput,
    getRequestContext(req),
  );
  res.status(200).json({ success: true, data: { appointment } });
}

export async function rescheduleAppointmentController(
  req: Request,
  res: Response,
) {
  const actor = getActor(req);
  const appointment = await rescheduleAppointmentService(
    actor,
    String(req.params.id),
    req.body as RescheduleAppointmentInput,
    getRequestContext(req),
  );
  res.status(200).json({ success: true, data: { appointment } });
}
