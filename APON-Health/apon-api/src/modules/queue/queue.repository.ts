import type { Prisma, QueueStatus } from '@prisma/client';
import { prisma } from '../../config/database.js';

const QUEUE_SELECT = {
  id: true,
  branchId: true,
  queueDate: true,
  departmentCode: true,
  serialNumber: true,
  tokenCode: true,
  patientId: true,
  doctorId: true,
  appointmentId: true,
  status: true,
  priority: true,
  calledAt: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
  branch: { select: { id: true, code: true, name: true } },
  patient: { select: { id: true, mrn: true, fullName: true, userId: true } },
  doctor: {
    select: {
      id: true,
      specialization: true,
      user: { select: { id: true, fullName: true } },
    },
  },
} as const;

export async function findQueueEntries(params: {
  branchIds?: string[];
  queueDate: Date;
  doctorId?: string;
  status?: QueueStatus;
  patientId?: string;
}) {
  const where: Prisma.QueueEntryWhereInput = {
    queueDate: params.queueDate,
    ...(params.branchIds ? { branchId: { in: params.branchIds } } : {}),
    ...(params.doctorId ? { doctorId: params.doctorId } : {}),
    ...(params.status ? { status: params.status } : {}),
    ...(params.patientId ? { patientId: params.patientId } : {}),
  };

  return prisma.queueEntry.findMany({
    where,
    select: QUEUE_SELECT,
    orderBy: [{ priority: 'desc' }, { serialNumber: 'asc' }],
  });
}

export async function findQueueEntryById(id: string) {
  return prisma.queueEntry.findUnique({
    where: { id },
    select: QUEUE_SELECT,
  });
}

export async function findActiveQueueByAppointment(appointmentId: string) {
  return prisma.queueEntry.findUnique({
    where: { appointmentId },
    select: { id: true, tokenCode: true, status: true },
  });
}

export async function createQueueEntryAtomic(params: {
  branchId: string;
  branchCode: string;
  queueDate: Date;
  departmentCode: string;
  patientId: string;
  doctorId: string | null;
  appointmentId: string | null;
  priority: number;
}) {
  return prisma.$transaction(async (tx) => {
    const counter = await tx.branchQueueCounter.upsert({
      where: {
        branchId_queueDate_departmentCode: {
          branchId: params.branchId,
          queueDate: params.queueDate,
          departmentCode: params.departmentCode,
        },
      },
      update: {
        lastSerial: { increment: 1 },
      },
      create: {
        branchId: params.branchId,
        queueDate: params.queueDate,
        departmentCode: params.departmentCode,
        lastSerial: 1,
      },
    });

    const serialNumber = counter.lastSerial;
    const deptShort = params.departmentCode.slice(0, 3).toUpperCase();
    const tokenCode = `${params.branchCode}-${deptShort}-${String(serialNumber).padStart(3, '0')}`;

    const entry = await tx.queueEntry.create({
      data: {
        branchId: params.branchId,
        queueDate: params.queueDate,
        departmentCode: params.departmentCode,
        serialNumber,
        tokenCode,
        patientId: params.patientId,
        doctorId: params.doctorId,
        appointmentId: params.appointmentId,
        priority: params.priority,
        status: 'WAITING',
      },
      select: QUEUE_SELECT,
    });

    if (params.appointmentId) {
      await tx.appointment.update({
        where: { id: params.appointmentId },
        data: { status: 'WAITING' },
      });
    }

    return entry;
  });
}

export async function callNextQueueEntryAtomic(params: {
  branchId: string;
  queueDate: Date;
  doctorId?: string;
  departmentCode?: string;
}) {
  return prisma.$transaction(async (tx) => {
    const candidate = await tx.queueEntry.findFirst({
      where: {
        branchId: params.branchId,
        queueDate: params.queueDate,
        status: 'WAITING',
        ...(params.doctorId ? { doctorId: params.doctorId } : {}),
        ...(params.departmentCode
          ? { departmentCode: params.departmentCode }
          : {}),
      },
      orderBy: [{ priority: 'desc' }, { serialNumber: 'asc' }],
      select: { id: true },
    });

    if (!candidate) return null;

    const updated = await tx.queueEntry.updateMany({
      where: { id: candidate.id, status: 'WAITING' },
      data: { status: 'CALLED', calledAt: new Date() },
    });

    if (updated.count === 0) {
      return 'CONFLICT' as const;
    }

    return tx.queueEntry.findUniqueOrThrow({
      where: { id: candidate.id },
      select: QUEUE_SELECT,
    });
  });
}

export async function transitionQueueEntryAtomic(params: {
  id: string;
  allowedFrom: QueueStatus[];
  toStatus: QueueStatus;
}) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.queueEntry.updateMany({
      where: {
        id: params.id,
        status: { in: params.allowedFrom },
      },
      data: {
        status: params.toStatus,
        ...(params.toStatus === 'CALLED' ? { calledAt: new Date() } : {}),
        ...(params.toStatus === 'COMPLETED' ? { completedAt: new Date() } : {}),
      },
    });

    if (updated.count === 0) {
      return null;
    }

    return tx.queueEntry.findUniqueOrThrow({
      where: { id: params.id },
      select: QUEUE_SELECT,
    });
  });
}
