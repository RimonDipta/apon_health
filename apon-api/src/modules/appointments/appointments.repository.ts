import { AppointmentStatus, Prisma } from '@prisma/client';
import { prisma } from '../../config/database.js';

const APPOINTMENT_SELECT = {
  id: true,
  appointmentNo: true,
  branchId: true,
  patientId: true,
  doctorId: true,
  bookedByUserId: true,
  startsAt: true,
  endsAt: true,
  status: true,
  requiresAttention: true,
  rescheduledFromId: true,
  reason: true,
  cancellationReason: true,
  createdAt: true,
  updatedAt: true,
  branch: { select: { id: true, code: true, name: true } },
  patient: { select: { id: true, mrn: true, fullName: true, phone: true, userId: true } },
  doctor: {
    select: {
      id: true,
      specialization: true,
      user: { select: { id: true, fullName: true } },
    },
  },
} as const;

export function isOverlapConstraintError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    // P2004 = constraint failed on database, P2010 = raw query failed (23P01 exclusion violation)
    if (error.code === 'P2004') return true;
    const msg = error.message ?? '';
    if (msg.includes('appointments_no_doctor_overlap') || msg.includes('23P01')) {
      return true;
    }
  }
  if (error instanceof Error) {
    return (
      error.message.includes('appointments_no_doctor_overlap') ||
      error.message.includes('23P01')
    );
  }
  return false;
}

export async function findAppointments(params: {
  branchIds?: string[];
  doctorId?: string;
  patientId?: string;
  status?: AppointmentStatus;
  startUtc?: Date;
  endUtc?: Date;
  requiresAttention?: boolean;
  skip: number;
  take: number;
}) {
  const where: Prisma.AppointmentWhereInput = {
    ...(params.branchIds ? { branchId: { in: params.branchIds } } : {}),
    ...(params.doctorId ? { doctorId: params.doctorId } : {}),
    ...(params.patientId ? { patientId: params.patientId } : {}),
    ...(params.status ? { status: params.status } : {}),
    ...(params.requiresAttention !== undefined
      ? { requiresAttention: params.requiresAttention }
      : {}),
    ...(params.startUtc && params.endUtc
      ? { startsAt: { gte: params.startUtc, lt: params.endUtc } }
      : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.appointment.findMany({
      where,
      select: APPOINTMENT_SELECT,
      orderBy: { startsAt: 'asc' },
      skip: params.skip,
      take: params.take,
    }),
    prisma.appointment.count({ where }),
  ]);

  return { items, total };
}

export async function findAppointmentById(id: string) {
  return prisma.appointment.findUnique({
    where: { id },
    select: {
      ...APPOINTMENT_SELECT,
      statusHistory: {
        orderBy: { createdAt: 'asc' },
      },
    },
  });
}

export async function findBookingPrerequisites(params: {
  branchId: string;
  patientId: string;
  doctorId: string;
  startsAt: Date;
  endsAt: Date;
}) {
  const [branch, patient, doctor, blockingException, overlappingBooking] =
    await prisma.$transaction([
      prisma.branch.findUnique({
        where: { id: params.branchId },
        select: { id: true, code: true, name: true, isActive: true },
      }),
      prisma.patient.findUnique({
        where: { id: params.patientId },
        select: { id: true, mrn: true, fullName: true, userId: true, isActive: true },
      }),
      prisma.doctor.findUnique({
        where: { id: params.doctorId },
        select: {
          id: true,
          isActive: true,
          user: { select: { id: true, fullName: true } },
        },
      }),
      prisma.doctorScheduleException.findFirst({
        where: {
          doctorId: params.doctorId,
          OR: [{ branchId: null }, { branchId: params.branchId }],
          startsAt: { lt: params.endsAt },
          endsAt: { gt: params.startsAt },
        },
      }),
      prisma.appointment.findFirst({
        where: {
          doctorId: params.doctorId,
          status: { notIn: ['CANCELLED', 'NO_SHOW', 'RESCHEDULED'] },
          startsAt: { lt: params.endsAt },
          endsAt: { gt: params.startsAt },
        },
        select: { id: true },
      }),
    ]);

  return {
    branch,
    patient,
    doctor,
    blockingException,
    overlappingBooking,
  };
}

export async function createAppointmentTransaction(params: {
  branchId: string;
  branchCode: string;
  patientId: string;
  doctorId: string;
  bookedByUserId: string;
  startsAt: Date;
  endsAt: Date;
  initialStatus: AppointmentStatus;
  reason: string | null;
  rescheduledFromId?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const count = await tx.appointment.count({
      where: { branchId: params.branchId },
    });
    const dateStamp = params.startsAt.toISOString().slice(0, 10).replace(/-/g, '');
    const appointmentNo = `APT-${params.branchCode}-${dateStamp}-${String(count + 1).padStart(4, '0')}`;

    const created = await tx.appointment.create({
      data: {
        appointmentNo,
        branchId: params.branchId,
        patientId: params.patientId,
        doctorId: params.doctorId,
        bookedByUserId: params.bookedByUserId,
        startsAt: params.startsAt,
        endsAt: params.endsAt,
        status: params.initialStatus,
        reason: params.reason,
        rescheduledFromId: params.rescheduledFromId ?? null,
      },
      select: APPOINTMENT_SELECT,
    });

    await tx.appointmentStatusHistory.create({
      data: {
        appointmentId: created.id,
        fromStatus: null,
        toStatus: params.initialStatus,
        changedByUserId: params.bookedByUserId,
        reason: params.reason,
      },
    });

    return created;
  });
}

export async function updateAppointmentStatusTransaction(params: {
  appointmentId: string;
  fromStatus: AppointmentStatus;
  toStatus: AppointmentStatus;
  changedByUserId: string;
  reason?: string;
  cancellationReason?: string;
}) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.appointment.update({
      where: { id: params.appointmentId },
      data: {
        status: params.toStatus,
        ...(params.cancellationReason
          ? { cancellationReason: params.cancellationReason }
          : {}),
        ...(params.toStatus === 'CANCELLED' ? { requiresAttention: false } : {}),
      },
      select: APPOINTMENT_SELECT,
    });

    await tx.appointmentStatusHistory.create({
      data: {
        appointmentId: params.appointmentId,
        fromStatus: params.fromStatus,
        toStatus: params.toStatus,
        changedByUserId: params.changedByUserId,
        reason: params.reason ?? params.cancellationReason ?? null,
      },
    });

    return updated;
  });
}

export async function rescheduleAppointmentTransaction(params: {
  oldAppointmentId: string;
  oldStatus: AppointmentStatus;
  branchId: string;
  branchCode: string;
  patientId: string;
  doctorId: string;
  actorUserId: string;
  startsAt: Date;
  endsAt: Date;
  reason: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    await tx.appointment.update({
      where: { id: params.oldAppointmentId },
      data: { status: 'RESCHEDULED', requiresAttention: false },
    });

    await tx.appointmentStatusHistory.create({
      data: {
        appointmentId: params.oldAppointmentId,
        fromStatus: params.oldStatus,
        toStatus: 'RESCHEDULED',
        changedByUserId: params.actorUserId,
        reason: params.reason,
      },
    });

    const count = await tx.appointment.count({
      where: { branchId: params.branchId },
    });
    const dateStamp = params.startsAt.toISOString().slice(0, 10).replace(/-/g, '');
    const appointmentNo = `APT-${params.branchCode}-${dateStamp}-${String(count + 1).padStart(4, '0')}`;

    const replacement = await tx.appointment.create({
      data: {
        appointmentNo,
        branchId: params.branchId,
        patientId: params.patientId,
        doctorId: params.doctorId,
        bookedByUserId: params.actorUserId,
        startsAt: params.startsAt,
        endsAt: params.endsAt,
        status: 'CONFIRMED',
        reason: params.reason,
        rescheduledFromId: params.oldAppointmentId,
      },
      select: APPOINTMENT_SELECT,
    });

    await tx.appointmentStatusHistory.create({
      data: {
        appointmentId: replacement.id,
        fromStatus: null,
        toStatus: 'CONFIRMED',
        changedByUserId: params.actorUserId,
        reason: 'Rescheduled appointment',
      },
    });

    return replacement;
  });
}
