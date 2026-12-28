import type { Request, Response } from 'express';
import { AppError } from '../../utils/AppError.js';
import type { RequestContext } from '../auth/auth.service.js';
import type {
  CreateDoctorInput,
  CreateDoctorScheduleInput,
  CreateScheduleExceptionInput,
  DoctorSlotsQuery,
  ListDoctorsQuery,
  UpdateDoctorInput,
} from './doctors.schema.js';
import {
  addDoctorScheduleService,
  addScheduleExceptionService,
  createDoctorService,
  getDoctorAvailableSlotsService,
  getDoctorDetailService,
  listDoctorsService,
  updateDoctorService,
} from './doctors.service.js';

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

export async function listDoctorsController(req: Request, res: Response) {
  const actor = getActor(req);
  const query = (res.locals.validatedQuery ?? {}) as ListDoctorsQuery;
  const doctors = await listDoctorsService(actor, query);
  res.status(200).json({ success: true, data: { doctors } });
}

export async function getDoctorController(req: Request, res: Response) {
  const doctor = await getDoctorDetailService(String(req.params.id));
  res.status(200).json({ success: true, data: { doctor } });
}

export async function createDoctorController(req: Request, res: Response) {
  const actor = getActor(req);
  const doctor = await createDoctorService(
    actor,
    req.body as CreateDoctorInput,
    getRequestContext(req),
  );
  res.status(201).json({ success: true, data: { doctor } });
}

export async function updateDoctorController(req: Request, res: Response) {
  const actor = getActor(req);
  const doctor = await updateDoctorService(
    actor,
    String(req.params.id),
    req.body as UpdateDoctorInput,
    getRequestContext(req),
  );
  res.status(200).json({ success: true, data: { doctor } });
}

export async function addDoctorScheduleController(req: Request, res: Response) {
  const actor = getActor(req);
  const schedule = await addDoctorScheduleService(
    actor,
    String(req.params.id),
    req.body as CreateDoctorScheduleInput,
    getRequestContext(req),
  );
  res.status(201).json({ success: true, data: { schedule } });
}

export async function addScheduleExceptionController(
  req: Request,
  res: Response,
) {
  const actor = getActor(req);
  const result = await addScheduleExceptionService(
    actor,
    String(req.params.id),
    req.body as CreateScheduleExceptionInput,
    getRequestContext(req),
  );
  res.status(201).json({ success: true, data: result });
}

export async function getDoctorSlotsController(req: Request, res: Response) {
  const query = res.locals.validatedQuery as DoctorSlotsQuery;
  const slots = await getDoctorAvailableSlotsService(
    String(req.params.id),
    query,
  );
  res.status(200).json({ success: true, data: { slots } });
}
