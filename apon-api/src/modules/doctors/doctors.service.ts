import type { AuthUser } from '../../types/auth.types.js';
import { AppError } from '../../utils/AppError.js';
import {
  businessDateTimeToUtc,
  formatTimeInBusinessTz,
  getBusinessDayUtcBounds,
} from '../../utils/timezone.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import type { RequestContext } from '../auth/auth.service.js';
import { dispatchNotification } from '../notifications/notifications.service.js';
import {
  createDoctorProfile,
  createDoctorScheduleRecord,
  createExceptionAndFlagAppointments,
  findDoctorDetailById,
  findDoctorSchedulesForDay,
  findDoctorSlotInputs,
  findDoctors,
  updateDoctorProfile,
} from './doctors.repository.js';
import type {
  CreateDoctorInput,
  CreateDoctorScheduleInput,
  CreateScheduleExceptionInput,
  DoctorSlotsQuery,
  ListDoctorsQuery,
  UpdateDoctorInput,
} from './doctors.schema.js';

function timeToMinutes(hm: string): number {
  const [h, m] = hm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

function ensureBranchPermission(actor: AuthUser, branchId: string): void {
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

export async function listDoctorsService(
  actor: AuthUser,
  query: ListDoctorsQuery,
) {
  if (query.branchId && actor.role !== 'SUPER_ADMIN' && actor.role !== 'PATIENT') {
    ensureBranchPermission(actor, query.branchId);
  }

  return findDoctors(query);
}

export async function getDoctorDetailService(id: string) {
  const doctor = await findDoctorDetailById(id);
  if (!doctor) {
    throw new AppError('Doctor profile not found', 404, 'DOCTOR_NOT_FOUND');
  }
  return doctor;
}

export async function createDoctorService(
  actor: AuthUser,
  input: CreateDoctorInput,
  ctx: RequestContext,
) {
  const created = await createDoctorProfile({
    userId: input.userId,
    bmdcRegNo: input.bmdcRegNo,
    specialization: input.specialization,
    qualification: input.qualification,
    defaultConsultationFee: input.defaultConsultationFee.toFixed(2),
  });

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: actor.branchId,
    action: 'DOCTOR_PROFILE_CREATED',
    resourceType: 'DOCTOR',
    resourceId: created.id,
    ...ctx,
  });

  return created;
}

export async function updateDoctorService(
  actor: AuthUser,
  id: string,
  input: UpdateDoctorInput,
  ctx: RequestContext,
) {
  await getDoctorDetailService(id);

  const updated = await updateDoctorProfile(id, {
    ...(input.specialization !== undefined
      ? { specialization: input.specialization }
      : {}),
    ...(input.qualification !== undefined
      ? { qualification: input.qualification }
      : {}),
    ...(input.defaultConsultationFee !== undefined
      ? { defaultConsultationFee: input.defaultConsultationFee.toFixed(2) }
      : {}),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
  });

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: actor.branchId,
    action: 'DOCTOR_PROFILE_UPDATED',
    resourceType: 'DOCTOR',
    resourceId: id,
    ...ctx,
  });

  return updated;
}

export async function addDoctorScheduleService(
  actor: AuthUser,
  doctorId: string,
  input: CreateDoctorScheduleInput,
  ctx: RequestContext,
) {
  ensureBranchPermission(actor, input.branchId);
  await getDoctorDetailService(doctorId);

  const startMins = timeToMinutes(input.startTime);
  const endMins = timeToMinutes(input.endTime);
  if (endMins <= startMins) {
    throw new AppError(
      'endTime must be after startTime',
      400,
      'INVALID_SCHEDULE_WINDOW',
    );
  }

  if (
    (input.breakStartTime && !input.breakEndTime) ||
    (!input.breakStartTime && input.breakEndTime)
  ) {
    throw new AppError(
      'Both breakStartTime and breakEndTime must be provided together',
      400,
      'INVALID_BREAK_WINDOW',
    );
  }

  if (input.breakStartTime && input.breakEndTime) {
    const bStart = timeToMinutes(input.breakStartTime);
    const bEnd = timeToMinutes(input.breakEndTime);
    if (bEnd <= bStart || bStart < startMins || bEnd > endMins) {
      throw new AppError(
        'Break window must fall inside the schedule window',
        400,
        'INVALID_BREAK_WINDOW',
      );
    }
  }

  const existingDaySchedules = await findDoctorSchedulesForDay(
    doctorId,
    input.dayOfWeek,
  );
  const hasOverlap = existingDaySchedules.some((existing) => {
    const exStart = timeToMinutes(existing.startTime);
    const exEnd = timeToMinutes(existing.endTime);
    return startMins < exEnd && endMins > exStart;
  });

  if (hasOverlap) {
    throw new AppError(
      'Doctor already has an overlapping schedule on this day across branches',
      409,
      'SCHEDULE_OVERLAP',
    );
  }

  const created = await createDoctorScheduleRecord({
    doctorId,
    branchId: input.branchId,
    dayOfWeek: input.dayOfWeek,
    startTime: input.startTime,
    endTime: input.endTime,
    breakStartTime: input.breakStartTime ?? null,
    breakEndTime: input.breakEndTime ?? null,
    slotDurationMinutes: input.slotDurationMinutes,
    consultationFee: input.consultationFee.toFixed(2),
    roomNumber: input.roomNumber ?? null,
  });

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: input.branchId,
    action: 'DOCTOR_SCHEDULE_ADDED',
    resourceType: 'DOCTOR_SCHEDULE',
    resourceId: created.id,
    ...ctx,
  });

  return created;
}

export async function addScheduleExceptionService(
  actor: AuthUser,
  doctorId: string,
  input: CreateScheduleExceptionInput,
  ctx: RequestContext,
) {
  if (input.branchId) {
    ensureBranchPermission(actor, input.branchId);
  }

  const doctor = await getDoctorDetailService(doctorId);
  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);

  if (endsAt <= startsAt) {
    throw new AppError(
      'Exception end time must be after start time',
      400,
      'INVALID_EXCEPTION_RANGE',
    );
  }

  const { exception, affectedAppointments, receptionistIds } =
    await createExceptionAndFlagAppointments({
      doctorId,
      branchId: input.branchId ?? null,
      exceptionType: input.exceptionType,
      startsAt,
      endsAt,
      reason: input.reason,
      createdByUserId: actor.userId,
    });

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: input.branchId ?? actor.branchId,
    action: 'DOCTOR_SCHEDULE_EXCEPTION_CREATED',
    resourceType: 'DOCTOR_SCHEDULE_EXCEPTION',
    resourceId: exception.id,
    metadata: { affectedAppointmentsCount: affectedAppointments.length },
    ...ctx,
  });

  // Notify affected portal patients & branch receptionists safely
  for (const appt of affectedAppointments) {
    if (appt.patient.userId) {
      await dispatchNotification({
        recipientUserId: appt.patient.userId,
        branchId: appt.branchId,
        category: 'APPOINTMENT',
        title: 'Doctor Schedule Change',
        message: `Your appointment ${appt.appointmentNo} with ${doctor.user.fullName} requires rescheduling due to: ${input.reason}.`,
        resourceType: 'APPOINTMENT',
        resourceId: appt.id,
        channel: 'SMS_SIMULATED',
      });
    }
  }

  if (affectedAppointments.length > 0) {
    for (const receptionistId of receptionistIds) {
      await dispatchNotification({
        recipientUserId: receptionistId,
        branchId: input.branchId ?? null,
        category: 'APPOINTMENT',
        title: 'Appointments Flagged for Attention',
        message: `${affectedAppointments.length} appointment(s) for ${doctor.user.fullName} require rescheduling or cancellation.`,
        resourceType: 'DOCTOR',
        resourceId: doctorId,
        channel: 'IN_APP',
      });
    }
  }

  return {
    exception,
    affectedAppointmentsCount: affectedAppointments.length,
  };
}

export interface AvailableSlot {
  startsAt: string;
  endsAt: string;
  localTime: string;
  available: boolean;
  roomNumber: string | null;
  consultationFee: string;
}

export async function getDoctorAvailableSlotsService(
  doctorId: string,
  query: DoctorSlotsQuery,
): Promise<AvailableSlot[]> {
  await getDoctorDetailService(doctorId);

  const { startUtc, endUtc, dayOfWeek } = getBusinessDayUtcBounds(query.date);
  const { schedules, exceptions, bookings } = await findDoctorSlotInputs({
    doctorId,
    branchId: query.branchId,
    dayOfWeek,
    startUtc,
    endUtc,
  });

  const slots: AvailableSlot[] = [];

  for (const schedule of schedules) {
    const windowStart = businessDateTimeToUtc(query.date, schedule.startTime);
    const windowEnd = businessDateTimeToUtc(query.date, schedule.endTime);
    const slotMs = schedule.slotDurationMinutes * 60_000;

    const breakStart = schedule.breakStartTime
      ? businessDateTimeToUtc(query.date, schedule.breakStartTime)
      : null;
    const breakEnd = schedule.breakEndTime
      ? businessDateTimeToUtc(query.date, schedule.breakEndTime)
      : null;

    for (
      let cursor = windowStart.getTime();
      cursor + slotMs <= windowEnd.getTime();
      cursor += slotMs
    ) {
      const slotStart = new Date(cursor);
      const slotEnd = new Date(cursor + slotMs);

      if (breakStart && breakEnd && slotStart < breakEnd && slotEnd > breakStart) {
        continue;
      }

      const blockedByException = exceptions.some(
        (ex) => slotStart < ex.endsAt && slotEnd > ex.startsAt,
      );
      if (blockedByException) {
        continue;
      }

      const isBooked = bookings.some(
        (b) => slotStart < b.endsAt && slotEnd > b.startsAt,
      );

      slots.push({
        startsAt: slotStart.toISOString(),
        endsAt: slotEnd.toISOString(),
        localTime: formatTimeInBusinessTz(slotStart),
        available: !isBooked,
        roomNumber: schedule.roomNumber,
        consultationFee: schedule.consultationFee.toString(),
      });
    }
  }

  return slots;
}
