import type { Gender, Prisma } from '@prisma/client';
import { prisma } from '../../config/database.js';

const PATIENT_SELECT = {
  id: true,
  mrn: true,
  userId: true,
  registeredBranchId: true,
  fullName: true,
  dateOfBirth: true,
  gender: true,
  phone: true,
  email: true,
  address: true,
  bloodGroup: true,
  emergencyContactName: true,
  emergencyContactPhone: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  registeredBranch: {
    select: { id: true, code: true, name: true },
  },
  branchProfiles: {
    select: {
      id: true,
      branchId: true,
      firstVisitAt: true,
      lastVisitAt: true,
      notes: true,
      branch: {
        select: { id: true, code: true, name: true },
      },
    },
  },
} as const;

export async function findDuplicatePatient(params: {
  phone: string;
  dateOfBirth: Date;
  fullName: string;
}) {
  return prisma.patient.findFirst({
    where: {
      OR: [
        {
          phone: params.phone,
          dateOfBirth: params.dateOfBirth,
        },
        {
          phone: params.phone,
          fullName: { equals: params.fullName, mode: 'insensitive' },
        },
      ],
    },
    select: {
      id: true,
      mrn: true,
      fullName: true,
      registeredBranchId: true,
    },
  });
}

export async function createPatientRecord(params: {
  registeredBranchId: string;
  fullName: string;
  dateOfBirth: Date;
  gender: Gender;
  phone: string;
  email: string | null;
  address: string | null;
  bloodGroup: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const year = new Date().getUTCFullYear();
    const count = await tx.patient.count();
    const mrn = `APON-${year}-${String(count + 1).padStart(6, '0')}`;

    const patient = await tx.patient.create({
      data: {
        mrn,
        registeredBranchId: params.registeredBranchId,
        fullName: params.fullName,
        dateOfBirth: params.dateOfBirth,
        gender: params.gender,
        phone: params.phone,
        email: params.email,
        address: params.address,
        bloodGroup: params.bloodGroup,
        emergencyContactName: params.emergencyContactName,
        emergencyContactPhone: params.emergencyContactPhone,
      },
    });

    await tx.patientBranchProfile.create({
      data: {
        patientId: patient.id,
        branchId: params.registeredBranchId,
      },
    });

    return tx.patient.findUniqueOrThrow({
      where: { id: patient.id },
      select: PATIENT_SELECT,
    });
  });
}

export async function searchPatientsRecords(params: {
  branchIds?: string[];
  search?: string;
  skip: number;
  take: number;
}) {
  const where: Prisma.PatientWhereInput = {
    ...(params.branchIds
      ? {
          OR: [
            { registeredBranchId: { in: params.branchIds } },
            { branchProfiles: { some: { branchId: { in: params.branchIds } } } },
          ],
        }
      : {}),
    ...(params.search
      ? {
          AND: [
            {
              OR: [
                { mrn: { contains: params.search, mode: 'insensitive' } },
                { fullName: { contains: params.search, mode: 'insensitive' } },
                { phone: { contains: params.search, mode: 'insensitive' } },
              ],
            },
          ],
        }
      : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.patient.findMany({
      where,
      select: PATIENT_SELECT,
      orderBy: { createdAt: 'desc' },
      skip: params.skip,
      take: params.take,
    }),
    prisma.patient.count({ where }),
  ]);

  return { items, total };
}

export async function findPatientDetailById(id: string) {
  return prisma.patient.findUnique({
    where: { id },
    select: PATIENT_SELECT,
  });
}

export async function findPatientByUserId(userId: string) {
  return prisma.patient.findUnique({
    where: { userId },
    select: PATIENT_SELECT,
  });
}

export async function updatePatientRecord(
  id: string,
  data: Prisma.PatientUpdateInput,
) {
  return prisma.patient.update({
    where: { id },
    data,
    select: PATIENT_SELECT,
  });
}

export async function upsertPatientBranchProfile(params: {
  patientId: string;
  branchId: string;
  notes?: string;
}) {
  await prisma.patientBranchProfile.upsert({
    where: {
      patientId_branchId: {
        patientId: params.patientId,
        branchId: params.branchId,
      },
    },
    update: {
      lastVisitAt: new Date(),
      ...(params.notes !== undefined ? { notes: params.notes } : {}),
    },
    create: {
      patientId: params.patientId,
      branchId: params.branchId,
      notes: params.notes ?? null,
    },
  });

  return prisma.patient.findUniqueOrThrow({
    where: { id: params.patientId },
    select: PATIENT_SELECT,
  });
}
