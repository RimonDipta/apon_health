import type { DiagnosticOrderStatus, Prisma } from '@prisma/client';
import { prisma } from '../../config/database.js';

const ORDER_INCLUDE = {
  branch: { select: { id: true, code: true, name: true } },
  patient: { select: { id: true, mrn: true, fullName: true, userId: true } },
  orderedByDoctor: {
    select: { id: true, user: { select: { id: true, fullName: true } } },
  },
  items: {
    include: {
      test: {
        select: {
          id: true,
          code: true,
          name: true,
          category: true,
          sampleType: true,
          turnaroundHours: true,
        },
      },
    },
  },
} as const;

export async function findDiagnosticCatalog(branchId?: string) {
  return prisma.diagnosticTest.findMany({
    where: { isActive: true },
    include: branchId
      ? {
          branchPricings: {
            where: { branchId, isAvailable: true },
          },
        }
      : undefined,
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
  });
}

export async function createDiagnosticTestRecord(params: {
  code: string;
  name: string;
  category: string;
  sampleType: string;
  turnaroundHours: number;
  basePrice: string;
}) {
  return prisma.diagnosticTest.create({ data: params });
}

export async function findDiagnosticOrders(params: {
  branchIds?: string[];
  patientId?: string;
  status?: DiagnosticOrderStatus;
}) {
  return prisma.diagnosticOrder.findMany({
    where: {
      ...(params.branchIds ? { branchId: { in: params.branchIds } } : {}),
      ...(params.patientId ? { patientId: params.patientId } : {}),
      ...(params.status ? { status: params.status } : {}),
    },
    include: ORDER_INCLUDE,
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
}

export async function createDiagnosticOrderTransaction(params: {
  branchId: string;
  branchCode: string;
  patientId: string;
  orderedByDoctorId: string | null;
  appointmentId: string | null;
  clinicalNotes: string | null;
  testIds: string[];
}) {
  return prisma.$transaction(async (tx) => {
    const tests = await tx.diagnosticTest.findMany({
      where: { id: { in: params.testIds }, isActive: true },
      include: {
        branchPricings: {
          where: { branchId: params.branchId, isAvailable: true },
        },
      },
    });

    if (tests.length !== params.testIds.length) {
      return null;
    }

    const count = await tx.diagnosticOrder.count({
      where: { branchId: params.branchId },
    });
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const orderNo = `LAB-${params.branchCode}-${dateStamp}-${String(count + 1).padStart(4, '0')}`;

    return tx.diagnosticOrder.create({
      data: {
        orderNo,
        branchId: params.branchId,
        patientId: params.patientId,
        orderedByDoctorId: params.orderedByDoctorId,
        appointmentId: params.appointmentId,
        clinicalNotes: params.clinicalNotes,
        status: 'ORDERED',
        items: {
          create: tests.map((test) => ({
            testId: test.id,
            unitPrice:
              test.branchPricings[0]?.price.toString() ??
              test.basePrice.toString(),
            sampleStatus: 'PENDING',
          })),
        },
      },
      include: ORDER_INCLUDE,
    });
  });
}

export async function findDiagnosticItemWithOrder(itemId: string) {
  return prisma.diagnosticOrderItem.findUnique({
    where: { id: itemId },
    include: {
      test: { select: { id: true, code: true, name: true } },
      order: {
        select: {
          id: true,
          orderNo: true,
          branchId: true,
          patientId: true,
          status: true,
          patient: { select: { id: true, userId: true, mrn: true } },
        },
      },
    },
  });
}

export async function updateDiagnosticItemRecord(
  itemId: string,
  orderId: string,
  itemData: Prisma.DiagnosticOrderItemUpdateInput,
  orderStatus?: DiagnosticOrderStatus,
) {
  return prisma.$transaction(async (tx) => {
    const item = await tx.diagnosticOrderItem.update({
      where: { id: itemId },
      data: itemData,
      include: {
        test: { select: { id: true, code: true, name: true } },
      },
    });

    if (orderStatus) {
      await tx.diagnosticOrder.update({
        where: { id: orderId },
        data: { status: orderStatus },
      });
    }

    return item;
  });
}
