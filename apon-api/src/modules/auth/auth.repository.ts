import { prisma } from '../../config/database.js';

const USER_AUTH_INCLUDE = {
  primaryBranch: {
    select: {
      id: true,
      code: true,
      name: true,
      isActive: true,
    },
  },
  branchAccesses: {
    where: { revokedAt: null },
    select: {
      branch: {
        select: {
          id: true,
          code: true,
          name: true,
          isActive: true,
        },
      },
    },
  },
} as const;

export async function findUserForAuthByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email },
    include: USER_AUTH_INCLUDE,
  });
}

export async function findUserForAuthById(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    include: USER_AUTH_INCLUDE,
  });
}

export async function createRefreshSessionRecord(params: {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  ipAddress?: string;
  userAgent?: string;
}) {
  return prisma.$transaction(async (tx) => {
    const session = await tx.refreshSession.create({
      data: {
        userId: params.userId,
        tokenHash: params.tokenHash,
        expiresAt: params.expiresAt,
        ipAddress: params.ipAddress ?? null,
        userAgent: params.userAgent ?? null,
      },
    });

    await tx.user.update({
      where: { id: params.userId },
      data: { lastLoginAt: new Date() },
    });

    return session;
  });
}

export async function findRefreshSessionByHash(tokenHash: string) {
  return prisma.refreshSession.findUnique({
    where: { tokenHash },
  });
}

export async function rotateRefreshSessionRecord(params: {
  oldSessionId: string;
  userId: string;
  newTokenHash: string;
  expiresAt: Date;
  ipAddress?: string;
  userAgent?: string;
}) {
  return prisma.$transaction(async (tx) => {
    await tx.refreshSession.update({
      where: { id: params.oldSessionId },
      data: { revokedAt: new Date() },
    });

    return tx.refreshSession.create({
      data: {
        userId: params.userId,
        tokenHash: params.newTokenHash,
        expiresAt: params.expiresAt,
        ipAddress: params.ipAddress ?? null,
        userAgent: params.userAgent ?? null,
      },
    });
  });
}

export async function revokeRefreshSessionByHash(tokenHash: string) {
  return prisma.refreshSession.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllUserRefreshSessions(userId: string) {
  return prisma.refreshSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
