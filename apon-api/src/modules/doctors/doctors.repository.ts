import { Prisma, type ScheduleExceptionType } from '@prisma/client';
import { prisma } from '../../config/database.js';

const DOCTOR_INCLUDE = Prisma.validator<Prisma.DoctorInclude>()({
  user: {
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      isActive: true,
    },
  },
  branchSchedules: {
    where: { isActive: true },
    include: {
      branch: {
        select: { id: true, code: true, name: true },
      },
    },
    orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
  },
});

export async function findDoctors(filter: {
  branchId?: string;
  specialization?: string;
  isActive?: boolean;
}) {
  const where: Prisma.DoctorWhereInput = {
    ...(filter.isActive !== undefined ? { isActive: filter.isActive } : {}),
    ...(filter.specialization
      ? {
          specialization: {
            contains: filter.specialization,
            mode: 'insensitive',
          },
        }
      : {}),
    ...(filter.branchId
      ? {
          branchSchedules: {
            some: { branchId: filter.branchId, isActive: true },
          },
        }
      : {}),
  };

  return prisma.doctor.findMany({
    where,
    include: DOCTOR_INCLUDE,
    orderBy: { createdAt: 'desc' },
  });
}

export async function findDoctorDetailById(id: string) {
  return prisma.doctor.findUnique({
    where: { id },
    include: {
      ...DOCTOR_INCLUDE,
      scheduleExceptions: {
        orderBy: { startsAt: 'desc' },
        take: 20,
        include: {
          branch: { select: { id: true, code: true, name: true } },
        },
      },
      appointments: {
        orderBy: { startsAt: 'desc' },
        take: 20,
        select: {
          id: true,
          appointmentNo: true,
          startsAt: true,
          endsAt: true,
          status: true,
          requiresAttention: true,
          branch: { select: { id: true, code: true, name: true } },
          patient: { select: { id: true, mrn: true, fullName: true } },
        },
      },
    },
  });
}

export async function createDoctorProfile(params: {
  userId: string;
  bmdcRegNo: string;
  specialization: string;
  qualification: string;
  defaultConsultationFee: string;
}) {
  return prisma.doctor.create({
    data: params,
    include: DOCTOR_INCLUDE,
  });
}

export async function updateDoctorProfile(
  id: string,
  data: Prisma.DoctorUpdateInput,
) {
  return prisma.doctor.update({
    where: { id },
    data,
    include: DOCTOR_INCLUDE,
  });
}

export async function findDoctorSchedulesForDay(
  doctorId: string,
  dayOfWeek: number,
) {
  return prisma.doctorBranchSchedule.findMany({
    where: { doctorId, dayOfWeek, isActive: true },
  });
}

export async function createDoctorScheduleRecord(params: {
  doctorId: string;
  branchId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  breakStartTime: string | null;
  breakEndTime: string | null;
  slotDurationMinutes: number;
  consultationFee: string;
  roomNumber: string | null;
}) {
  return prisma.doctorBranchSchedule.create({
    data: params,
    include: {
      branch: { select: { id: true, code: true, name: true } },
    },
  });
}

export async function createExceptionAndFlagAppointments(params: {
  doctorId: string;
  branchId: string | null;
  exceptionType: ScheduleExceptionType;
  startsAt: Date;
  endsAt: Date;
  reason: string;
  createdByUserId: string;
}) {
  return prisma.$transaction(async (tx) => {
    const exception = await tx.doctorScheduleException.create({
      data: params,
    });

    const affectedAppointments = await tx.appointment.findMany({
      where: {
        doctorId: params.doctorId,
        ...(params.branchId ? { branchId: params.branchId } : {}),
        status: { in: ['REQUESTED', 'SCHEDULED', 'CONFIRMED'] },
        startsAt: { lt: params.endsAt },
        endsAt: { gt: params.startsAt },
      },
      select: {
        id: true,
        appointmentNo: true,
        branchId: true,
        startsAt: true,
        patient: { select: { id: true, userId: true, fullName: true } },
      },
    });

    if (affectedAppointments.length > 0) {
      await tx.appointment.updateMany({
        where: {
          id: { in: affectedAppointments.map((a) => a.id) },
        },
        data: { requiresAttention: true },
      });
    }

    const receptionistIds = await tx.user.findMany({
      where: {
        role: 'RECEPTIONIST',
        isActive: true,
        ...(params.branchId ? { primaryBranchId: params.branchId } : {}),
      },
      select: { id: true },
    });

    return {
      exception,
      affectedAppointments,
      receptionistIds: receptionistIds.map((r) => r.id),
    };
  });
}

export async function findDoctorSlotInputs(params: {
  doctorId: string;
  branchId: string;
  dayOfWeek: number;
  startUtc: Date;
  endUtc: Date;
}) {
  const [schedules, exceptions, bookings] = await prisma.$transaction([
    prisma.doctorBranchSchedule.findMany({
      where: {
        doctorId: params.doctorId,
        branchId: params.branchId,
        dayOfWeek: params.dayOfWeek,
        isActive: true,
      },
      orderBy: { startTime: 'asc' },
    }),
    prisma.doctorScheduleException.findMany({
      where: {
        doctorId: params.doctorId,
        OR: [{ branchId: null }, { branchId: params.branchId }],
        startsAt: { lt: params.endUtc },
        endsAt: { gt: params.startUtc },
      },
    }),
    prisma.appointment.findMany({
      where: {
        doctorId: params.doctorId,
        status: { notIn: ['CANCELLED', 'NO_SHOW', 'RESCHEDULED'] },
        startsAt: { lt: params.endUtc },
        endsAt: { gt: params.startUtc },
      },
      select: { startsAt: true, endsAt: true },
    }),
  ]);

  return { schedules, exceptions, bookings };
}
