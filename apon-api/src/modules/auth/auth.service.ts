import { env } from '../../config/env.js';
import { getPermissionsForRole, type Permission } from '../../config/permissions.js';
import type { AuthUser, UserRole } from '../../types/auth.types.js';
import { AppError } from '../../utils/AppError.js';
import {
  hashToken,
  parseDurationToMs,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../../utils/jwt.js';
import { verifyPassword } from '../../utils/password.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import {
  createRefreshSessionRecord,
  findRefreshSessionByHash,
  findUserForAuthByEmail,
  findUserForAuthById,
  revokeAllUserRefreshSessions,
  revokeRefreshSessionByHash,
  rotateRefreshSessionRecord,
} from './auth.repository.js';

export interface RequestContext {
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
}

export interface BranchSummary {
  id: string;
  code: string;
  name: string;
}

export interface SanitizedUserProfile {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  isActive: boolean;
  primaryBranch: BranchSummary | null;
  allowedBranches: BranchSummary[];
  permissions: readonly Permission[];
}

export interface AuthTokensResult {
  user: SanitizedUserProfile;
  accessToken: string;
  refreshToken: string;
}

type DbAuthUser = NonNullable<Awaited<ReturnType<typeof findUserForAuthById>>>;

function extractAllowedBranches(user: DbAuthUser): BranchSummary[] {
  const branchMap = new Map<string, BranchSummary>();

  if (user.primaryBranch && user.primaryBranch.isActive) {
    branchMap.set(user.primaryBranch.id, {
      id: user.primaryBranch.id,
      code: user.primaryBranch.code,
      name: user.primaryBranch.name,
    });
  }

  for (const access of user.branchAccesses) {
    if (access.branch.isActive) {
      branchMap.set(access.branch.id, {
        id: access.branch.id,
        code: access.branch.code,
        name: access.branch.name,
      });
    }
  }

  return Array.from(branchMap.values());
}

function toSanitizedProfile(user: DbAuthUser): SanitizedUserProfile {
  const allowedBranches = extractAllowedBranches(user);
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive,
    primaryBranch: user.primaryBranch
      ? {
          id: user.primaryBranch.id,
          code: user.primaryBranch.code,
          name: user.primaryBranch.name,
        }
      : null,
    allowedBranches,
    permissions: getPermissionsForRole(user.role),
  };
}

function toAuthUserPayload(user: DbAuthUser, sessionId?: string): AuthUser {
  const allowedBranches = extractAllowedBranches(user);
  return {
    userId: user.id,
    role: user.role,
    branchId: user.primaryBranchId,
    allowedBranchIds: allowedBranches.map((branch) => branch.id),
    sessionId,
  };
}

export async function loginWithEmail(
  email: string,
  password: string,
  ctx: RequestContext,
): Promise<AuthTokensResult> {
  const user = await findUserForAuthByEmail(email);

  if (!user) {
    await recordAuditEvent({
      actorUserId: null,
      actorRole: 'SYSTEM',
      branchId: null,
      action: 'AUTH_LOGIN_FAILED',
      resourceType: 'AUTH_SESSION',
      metadata: { reason: 'UNKNOWN_ACCOUNT' },
      ...ctx,
    });
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const passwordMatches = await verifyPassword(password, user.passwordHash);
  if (!passwordMatches) {
    await recordAuditEvent({
      actorUserId: user.id,
      actorRole: user.role,
      branchId: user.primaryBranchId,
      action: 'AUTH_LOGIN_FAILED',
      resourceType: 'AUTH_SESSION',
      resourceId: user.id,
      metadata: { reason: 'INVALID_PASSWORD' },
      ...ctx,
    });
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    await recordAuditEvent({
      actorUserId: user.id,
      actorRole: user.role,
      branchId: user.primaryBranchId,
      action: 'AUTH_LOGIN_BLOCKED_INACTIVE',
      resourceType: 'AUTH_SESSION',
      resourceId: user.id,
      ...ctx,
    });
    throw new AppError(
      'Account is inactive. Please contact an administrator.',
      403,
      'ACCOUNT_INACTIVE',
    );
  }

  const refreshDurationMs = parseDurationToMs(
    env.JWT_REFRESH_EXPIRES_IN,
    7 * 24 * 60 * 60 * 1000,
  );
  const expiresAt = new Date(Date.now() + refreshDurationMs);

  const basePayload = toAuthUserPayload(user);
  const refreshToken = signRefreshToken(basePayload);
  const session = await createRefreshSessionRecord({
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    expiresAt,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
  });

  const accessToken = signAccessToken(toAuthUserPayload(user, session.id));

  await recordAuditEvent({
    actorUserId: user.id,
    actorRole: user.role,
    branchId: user.primaryBranchId,
    action: 'AUTH_LOGIN_SUCCESS',
    resourceType: 'AUTH_SESSION',
    resourceId: session.id,
    ...ctx,
  });

  return {
    user: toSanitizedProfile(user),
    accessToken,
    refreshToken,
  };
}

export async function refreshAuthSession(
  rawRefreshToken: string | undefined,
  ctx: RequestContext,
): Promise<AuthTokensResult> {
  if (!rawRefreshToken) {
    throw new AppError('Refresh token is required', 401, 'UNAUTHORIZED');
  }

  let verifiedPayload;
  try {
    verifiedPayload = verifyRefreshToken(rawRefreshToken);
  } catch {
    throw new AppError('Invalid or expired refresh token', 401, 'SESSION_EXPIRED');
  }

  if (verifiedPayload.type !== 'refresh') {
    throw new AppError('Invalid token type', 401, 'UNAUTHORIZED');
  }

  const tokenHash = hashToken(rawRefreshToken);
  const existingSession = await findRefreshSessionByHash(tokenHash);

  // Replay / reuse detection: valid JWT but missing or already revoked session
  if (!existingSession || existingSession.revokedAt !== null) {
    await revokeAllUserRefreshSessions(verifiedPayload.userId);
    await recordAuditEvent({
      actorUserId: verifiedPayload.userId,
      actorRole: verifiedPayload.role,
      branchId: verifiedPayload.branchId,
      action: 'AUTH_REFRESH_REPLAY_DETECTED',
      resourceType: 'AUTH_SESSION',
      resourceId: existingSession?.id,
      ...ctx,
    });
    throw new AppError(
      'Session invalidated due to token reuse. Please sign in again.',
      401,
      'TOKEN_REUSE_DETECTED',
    );
  }

  if (existingSession.expiresAt <= new Date()) {
    await revokeRefreshSessionByHash(tokenHash);
    throw new AppError('Session has expired. Please sign in again.', 401, 'SESSION_EXPIRED');
  }

  const user = await findUserForAuthById(existingSession.userId);
  if (!user || !user.isActive) {
    await revokeAllUserRefreshSessions(existingSession.userId);
    throw new AppError('Account is inactive or unavailable', 403, 'ACCOUNT_INACTIVE');
  }

  const refreshDurationMs = parseDurationToMs(
    env.JWT_REFRESH_EXPIRES_IN,
    7 * 24 * 60 * 60 * 1000,
  );
  const expiresAt = new Date(Date.now() + refreshDurationMs);
  const newRefreshToken = signRefreshToken(toAuthUserPayload(user));

  const newSession = await rotateRefreshSessionRecord({
    oldSessionId: existingSession.id,
    userId: user.id,
    newTokenHash: hashToken(newRefreshToken),
    expiresAt,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
  });

  const newAccessToken = signAccessToken(toAuthUserPayload(user, newSession.id));

  await recordAuditEvent({
    actorUserId: user.id,
    actorRole: user.role,
    branchId: user.primaryBranchId,
    action: 'AUTH_TOKEN_REFRESHED',
    resourceType: 'AUTH_SESSION',
    resourceId: newSession.id,
    ...ctx,
  });

  return {
    user: toSanitizedProfile(user),
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
  };
}

export async function logoutSession(
  rawRefreshToken: string | undefined,
  actor: AuthUser | undefined,
  ctx: RequestContext,
): Promise<void> {
  if (rawRefreshToken) {
    await revokeRefreshSessionByHash(hashToken(rawRefreshToken));
  }

  if (actor) {
    await recordAuditEvent({
      actorUserId: actor.userId,
      actorRole: actor.role,
      branchId: actor.branchId,
      action: 'AUTH_LOGOUT',
      resourceType: 'AUTH_SESSION',
      resourceId: actor.sessionId,
      ...ctx,
    });
  }
}

export async function revokeOwnSessions(
  actor: AuthUser,
  ctx: RequestContext,
): Promise<number> {
  const result = await revokeAllUserRefreshSessions(actor.userId);
  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: actor.branchId,
    action: 'AUTH_SESSIONS_REVOKED',
    resourceType: 'AUTH_SESSION',
    resourceId: actor.userId,
    metadata: { revokedCount: result.count },
    ...ctx,
  });
  return result.count;
}

export async function getAuthenticatedProfile(
  userId: string,
): Promise<SanitizedUserProfile> {
  const user = await findUserForAuthById(userId);
  if (!user || !user.isActive) {
    throw new AppError('Account is inactive or unavailable', 401, 'UNAUTHORIZED');
  }
  return toSanitizedProfile(user);
}
