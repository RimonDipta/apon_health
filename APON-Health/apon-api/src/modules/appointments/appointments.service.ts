import type { AppointmentStatus } from '@prisma/client';
import type { AuthUser } from '../../types/auth.types.js';
import { AppError } from '../../utils/AppError.js';
import { getBusinessDayUtcBounds } from '../../utils/timezone.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import type { RequestContext } from '../auth/auth.service.js';
import { dispatchNotification } from '../notifications/notifications.service.js';
import { findPatientByUserId } from '../patients/patients.repository.js';
import {
  createAppointmentTransaction,
  findAppointmentById,
  findAppointments,
  findBookingPrerequisites,
  isOverlapConstraintError,
  rescheduleAppointmentTransaction,
  updateAppointmentStatusTransaction,
} from './appointments.repository.js';
import type {
  BookAppointmentInput,
  CancelAppointmentInput,
  ListAppointmentsQuery,
  RescheduleAppointmentInput,
  TransitionAppointmentStatusInput,
} from './appointments.schema.js';

const ALLOWED_TRANSITIONS: Record<AppointmentStatus, readonly AppointmentStatus[]> = {
  REQUESTED: ['CONFIRMED', 'CANCELLED', 'RESCHEDULED'],
  SCHEDULED: ['CONFIRMED', 'CHECKED_IN', 'CANCELLED', 'NO_SHOW', 'RESCHEDULED'],
  CONFIRMED: ['CHECKED_IN', 'WAITING', 'CANCELLED', 'NO_SHOW', 'RESCHEDULED'],
  CHECKED_IN: ['WAITING', 'IN_CONSULTATION', 'CANCELLED', 'NO_SHOW'],
  WAITING: ['IN_CONSULTATION', 'CANCELLED', 'NO_SHOW'],
  IN_CONSULTATION: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
  RESCHEDULED: [],
};

function ensureBranchAccess(actor: AuthUser, branchId: string): void {
  if (actor.role === 'SUPER_ADMIN') return;
  if (
    !actor.allowedBranchIds.includes(branchId) &&
    actor.branchId !== branchId
  ) {
    throw new AppError(
      'Access restricted to your assigned branches',
      403,
      'BRANCH_ACCESS_DENIED',
    );
  }
}

export async function listAppointmentsService(
  actor: AuthUser,
  query: ListAppointmentsQuery,
) {
  let patientIdFilter = query.patientId;
  let branchIds: string[] | undefined;

  if (actor.role === 'PATIENT') {
    const selfPatient = await findPatientByUserId(actor.userId);
    if (!selfPatient) {
      return { items: [], total: 0, page: 1, limit: query.limit };
    }
    patientIdFilter = selfPatient.id;
  } else if (actor.role === 'SUPER_ADMIN') {
    branchIds = query.branchId ? [query.branchId] : undefined;
  } else {
    if (query.branchId) {
      ensureBranchAccess(actor, query.branchId);
      branchIds = [query.branchId];
    } else {
      branchIds =
        actor.allowedBranchIds.length > 0
          ? actor.allowedBranchIds
          : actor.branchId
            ? [actor.branchId]
            : [];
    }
  }

  const bounds = query.date ? getBusinessDayUtcBounds(query.date) : undefined;
  const skip = (query.page - 1) * query.limit;

  const { items, total } = await findAppointments({
    branchIds,
    doctorId: query.doctorId,
    patientId: patientIdFilter,
    status: query.status as AppointmentStatus | undefined,
    startUtc: bounds?.startUtc,
    endUtc: bounds?.endUtc,
    requiresAttention: query.requiresAttention,
    skip,
    take: query.limit,
  });

  return { items, total, page: query.page, limit: query.limit };
}

export async function getAppointmentDetailService(
  actor: AuthUser,
  id: string,
) {
  const appointment = await findAppointmentById(id);
  if (!appointment) {
    throw new AppError('Appointment not found', 404, 'APPOINTMENT_NOT_FOUND');
  }

  if (actor.role === 'PATIENT') {
    if (appointment.patient.userId !== actor.userId) {
      throw new AppError(
        'Patients may only view their own appointments',
        403,
        'FORBIDDEN',
      );
    }
  } else {
    ensureBranchAccess(actor, appointment.branchId);
  }

  return appointment;
}

export async function bookAppointmentService(
  actor: AuthUser,
  input: BookAppointmentInput,
  ctx: RequestContext,
) {
  if (actor.role !== 'PATIENT') {
    ensureBranchAccess(actor, input.branchId);
  }

  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);

  if (endsAt <= startsAt) {
    throw new AppError(
      'Appointment end time must be after start time',
      400,
      'INVALID_TIME_RANGE',
    );
  }

  const prereq = await findBookingPrerequisites({
    branchId: input.branchId,
    patientId: input.patientId,
    doctorId: input.doctorId,
    startsAt,
    endsAt,
  });

  if (!prereq.branch || !prereq.branch.isActive) {
    throw new AppError('Branch not found or inactive', 404, 'BRANCH_NOT_FOUND');
  }
  if (!prereq.patient || !prereq.patient.isActive) {
    throw new AppError('Patient not found or inactive', 404, 'PATIENT_NOT_FOUND');
  }
  if (actor.role === 'PATIENT' && prereq.patient.userId !== actor.userId) {
    throw new AppError(
      'Patients may only book appointments for themselves',
      403,
      'FORBIDDEN',
    );
  }
  if (!prereq.doctor || !prereq.doctor.isActive) {
    throw new AppError('Doctor not found or inactive', 404, 'DOCTOR_NOT_FOUND');
  }
  if (prereq.blockingException) {
    throw new AppError(
      `Doctor is unavailable during this window (${prereq.blockingException.reason})`,
      409,
      'DOCTOR_UNAVAILABLE',
    );
  }
  if (prereq.overlappingBooking) {
    throw new AppError(
      'Doctor is already booked for this time slot',
      409,
      'SLOT_CONFLICT',
    );
  }

  const initialStatus: AppointmentStatus =
    actor.role === 'PATIENT' ? 'REQUESTED' : 'CONFIRMED';

  let appointment;
  try {
    appointment = await createAppointmentTransaction({
      branchId: input.branchId,
      branchCode: prereq.branch.code,
      patientId: input.patientId,
      doctorId: input.doctorId,
      bookedByUserId: actor.userId,
      startsAt,
      endsAt,
      initialStatus,
      reason: input.reason ?? null,
    });
  } catch (error) {
    if (isOverlapConstraintError(error)) {
      throw new AppError(
        'Doctor is already booked for this time slot',
        409,
        'SLOT_CONFLICT',
      );
    }
    throw error;
  }

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: input.branchId,
    action: 'APPOINTMENT_BOOKED',
    resourceType: 'APPOINTMENT',
    resourceId: appointment.id,
    metadata: { appointmentNo: appointment.appointmentNo, status: initialStatus },
    ...ctx,
  });

  if (prereq.patient.userId) {
    await dispatchNotification({
      recipientUserId: prereq.patient.userId,
      branchId: input.branchId,
      category: 'APPOINTMENT',
      title: 'Appointment Confirmed',
      message: `Appointment ${appointment.appointmentNo} with ${prereq.doctor.user.fullName} is ${initialStatus.toLowerCase()}.`,
      resourceType: 'APPOINTMENT',
      resourceId: appointment.id,
      channel: 'EMAIL_SIMULATED',
    });
  }

  return appointment;
}

export async function transitionAppointmentStatusService(
  actor: AuthUser,
  id: string,
  input: TransitionAppointmentStatusInput,
  ctx: RequestContext,
) {
  const existing = await getAppointmentDetailService(actor, id);
  const targetStatus = input.status as AppointmentStatus;
  const allowed = ALLOWED_TRANSITIONS[existing.status];

  if (!allowed.includes(targetStatus)) {
    throw new AppError(
      `Invalid status transition from ${existing.status} to ${targetStatus}`,
      400,
      'INVALID_STATUS_TRANSITION',
    );
  }

  const updated = await updateAppointmentStatusTransaction({
    appointmentId: id,
    fromStatus: existing.status,
    toStatus: targetStatus,
    changedByUserId: actor.userId,
    reason: input.reason,
  });

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: existing.branchId,
    action: 'APPOINTMENT_STATUS_CHANGED',
    resourceType: 'APPOINTMENT',
    resourceId: id,
    metadata: { from: existing.status, to: targetStatus },
    ...ctx,
  });

  return updated;
}

export async function cancelAppointmentService(
  actor: AuthUser,
  id: string,
  input: CancelAppointmentInput,
  ctx: RequestContext,
) {
  const existing = await getAppointmentDetailService(actor, id);
  const allowed = ALLOWED_TRANSITIONS[existing.status];

  if (!allowed.includes('CANCELLED')) {
    throw new AppError(
      `Cannot cancel an appointment in ${existing.status} status`,
      400,
      'INVALID_STATUS_TRANSITION',
    );
  }

  const updated = await updateAppointmentStatusTransaction({
    appointmentId: id,
    fromStatus: existing.status,
    toStatus: 'CANCELLED',
    changedByUserId: actor.userId,
    cancellationReason: input.reason,
  });

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: existing.branchId,
    action: 'APPOINTMENT_CANCELLED',
    resourceType: 'APPOINTMENT',
    resourceId: id,
    metadata: { reason: input.reason },
    ...ctx,
  });

  if (existing.patient.userId) {
    await dispatchNotification({
      recipientUserId: existing.patient.userId,
      branchId: existing.branchId,
      category: 'APPOINTMENT',
      title: 'Appointment Cancelled',
      message: `Your appointment ${existing.appointmentNo} has been cancelled: ${input.reason}.`,
      resourceType: 'APPOINTMENT',
      resourceId: id,
      channel: 'SMS_SIMULATED',
    });
  }

  return updated;
}

export async function rescheduleAppointmentService(
  actor: AuthUser,
  id: string,
  input: RescheduleAppointmentInput,
  ctx: RequestContext,
) {
  const existing = await getAppointmentDetailService(actor, id);
  const allowed = ALLOWED_TRANSITIONS[existing.status];

  if (!allowed.includes('RESCHEDULED')) {
    throw new AppError(
      `Cannot reschedule an appointment in ${existing.status} status`,
      400,
      'INVALID_STATUS_TRANSITION',
    );
  }

  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);
  if (endsAt <= startsAt) {
    throw new AppError(
      'New end time must be after start time',
      400,
      'INVALID_TIME_RANGE',
    );
  }

  let replacement;
  try {
    replacement = await rescheduleAppointmentTransaction({
      oldAppointmentId: existing.id,
      oldStatus: existing.status,
      branchId: existing.branchId,
      branchCode: existing.branch.code,
      patientId: existing.patientId,
      doctorId: existing.doctorId,
      actorUserId: actor.userId,
      startsAt,
      endsAt,
      reason: input.reason ?? null,
    });
  } catch (error) {
    if (isOverlapConstraintError(error)) {
      throw new AppError(
        'Doctor is already booked for the requested reschedule slot',
        409,
        'SLOT_CONFLICT',
      );
    }
    throw error;
  }

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: existing.branchId,
    action: 'APPOINTMENT_RESCHEDULED',
    resourceType: 'APPOINTMENT',
    resourceId: replacement.id,
    metadata: {
      previousAppointmentId: existing.id,
      newAppointmentNo: replacement.appointmentNo,
    },
    ...ctx,
  });

  if (existing.patient.userId) {
    await dispatchNotification({
      recipientUserId: existing.patient.userId,
      branchId: existing.branchId,
      category: 'APPOINTMENT',
      title: 'Appointment Rescheduled',
      message: `Your appointment has been rescheduled to ${replacement.appointmentNo}.`,
      resourceType: 'APPOINTMENT',
      resourceId: replacement.id,
      channel: 'EMAIL_SIMULATED',
    });
  }

  return replacement;
}
