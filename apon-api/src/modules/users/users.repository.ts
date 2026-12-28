import type { Prisma } from '@prisma/client';
import { prisma } from '../../config/database.js';
import type { UserRole } from '../../types/auth.types.js';

const USER_PUBLIC_SELECT = {
  id: true,
  email: true,
  fullName: true,
  phone: true,
  role: true,
  primaryBranchId: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  primaryBranch: {
    select: { id: true, code: true, name: true },
  },
  branchAccesses: {
    where: { revokedAt: null },
    select: {
      branchId: true,
      isDefault: true,
      branch: {
        select: { id: true, code: true, name: true },
      },
    },
  },
} as const;

export async function findUsers(filter: {
  branchIds?: string[];
  excludeSuperAdmin?: boolean;
  role?: UserRole;
  isActive?: boolean;
  search?: string;
}) {
  const where: Prisma.UserWhereInput = {
    ...(filter.role ? { role: filter.role } : {}),
    ...(filter.excludeSuperAdmin ? { role: { not: 'SUPER_ADMIN' } } : {}),
    ...(filter.isActive !== undefined ? { isActive: filter.isActive } : {}),
    ...(filter.search
      ? {
          OR: [
            { fullName: { contains: filter.search, mode: 'insensitive' } },
            { email: { contains: filter.search, mode: 'insensitive' } },
          ],
        }
      : {}),
    ...(filter.branchIds
      ? {
          OR: [
            { primaryBranchId: { in: filter.branchIds } },
            {
              branchAccesses: {
                some: {
                  branchId: { in: filter.branchIds },
                  revokedAt: null,
                },
              },
            },
          ],
        }
      : {}),
  };

  return prisma.user.findMany({
    where,
    select: USER_PUBLIC_SELECT,
    orderBy: { createdAt: 'desc' },
  });
}

export async function findUserByIdWithBranches(id: string) {
  return prisma.user.findUnique({
    where: { id },
    select: USER_PUBLIC_SELECT,
  });
}

export async function findUserByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
}

export async function findActiveBranches(branchIds?: string[]) {
  return prisma.branch.findMany({
    where: {
      isActive: true,
      ...(branchIds ? { id: { in: branchIds } } : {}),
    },
    select: {
      id: true,
      code: true,
      name: true,
      timezone: true,
    },
    orderBy: { name: 'asc' },
  });
}

export async function findPatientAccessRecord(patientId: string) {
  return prisma.patient.findUnique({
    where: { id: patientId },
    select: {
      id: true,
      mrn: true,
      userId: true,
      registeredBranchId: true,
      fullName: true,
      isActive: true,
      branchProfiles: {
        select: { branchId: true },
      },
    },
  });
}

export async function createUserWithBranches(params: {
  email: string;
  passwordHash: string;
  fullName: string;
  phone?: string;
  role: UserRole;
  primaryBranchId: string | null;
  branchIds: string[];
}) {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: params.email,
        passwordHash: params.passwordHash,
        fullName: params.fullName,
        phone: params.phone ?? null,
        role: params.role,
        primaryBranchId: params.primaryBranchId,
      },
    });

    if (params.branchIds.length > 0) {
      await tx.userBranchAccess.createMany({
        data: params.branchIds.map((branchId) => ({
          userId: user.id,
          branchId,
          isDefault: branchId === params.primaryBranchId,
        })),
      });
    }

    return tx.user.findUniqueOrThrow({
      where: { id: user.id },
      select: USER_PUBLIC_SELECT,
    });
  });
}

export async function updateUserDetails(
  id: string,
  data: {
    fullName?: string;
    phone?: string | null;
    primaryBranchId?: string | null;
  },
) {
  return prisma.user.update({
    where: { id },
    data,
    select: USER_PUBLIC_SELECT,
  });
}

export async function updateUserRoleRecord(id: string, role: UserRole) {
  return prisma.user.update({
    where: { id },
    data: { role },
    select: USER_PUBLIC_SELECT,
  });
}

export async function replaceUserBranchAccess(params: {
  userId: string;
  branchIds: string[];
  primaryBranchId?: string;
}) {
  return prisma.$transaction(async (tx) => {
    await tx.userBranchAccess.updateMany({
      where: {
        userId: params.userId,
        branchId: { notIn: params.branchIds },
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    for (const branchId of params.branchIds) {
      await tx.userBranchAccess.upsert({
        where: {
          userId_branchId: { userId: params.userId, branchId },
        },
        update: {
          revokedAt: null,
          isDefault: branchId === params.primaryBranchId,
        },
        create: {
          userId: params.userId,
          branchId,
          isDefault: branchId === params.primaryBranchId,
        },
      });
    }

    if (params.primaryBranchId) {
      await tx.user.update({
        where: { id: params.userId },
        data: { primaryBranchId: params.primaryBranchId },
      });
    }

    return tx.user.findUniqueOrThrow({
      where: { id: params.userId },
      select: USER_PUBLIC_SELECT,
    });
  });
}

export async function updateUserStatusAndSessions(id: string, isActive: boolean) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id },
      data: { isActive },
      select: USER_PUBLIC_SELECT,
    });

    if (!isActive) {
      await tx.refreshSession.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    return updated;
  });
}
