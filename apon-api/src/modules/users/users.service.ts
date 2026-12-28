import type { AuthUser, UserRole } from '../../types/auth.types.js';
import { AppError } from '../../utils/AppError.js';
import { hashPassword } from '../../utils/password.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import type { RequestContext } from '../auth/auth.service.js';
import {
  createUserWithBranches,
  findActiveBranches,
  findPatientAccessRecord,
  findUserByEmail,
  findUserByIdWithBranches,
  findUsers,
  replaceUserBranchAccess,
  updateUserDetails,
  updateUserRoleRecord,
  updateUserStatusAndSessions,
} from './users.repository.js';
import type {
  AssignBranchesInput,
  AssignRoleInput,
  CreateUserInput,
  ListUsersQuery,
  UpdateStatusInput,
  UpdateUserInput,
} from './users.schema.js';

const BRANCH_ADMIN_ASSIGNABLE_ROLES: readonly UserRole[] = [
  'RECEPTIONIST',
  'DOCTOR',
  'LAB_TECHNICIAN',
  'PATIENT',
];

function ensureActorCanManageBranches(
  actor: AuthUser,
  branchIds: string[],
): void {
  if (actor.role === 'SUPER_ADMIN') return;

  for (const branchId of branchIds) {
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
}

function ensureActorCanManageTargetUser(
  actor: AuthUser,
  targetUser: NonNullable<Awaited<ReturnType<typeof findUserByIdWithBranches>>>,
): void {
  if (actor.role === 'SUPER_ADMIN') return;

  if (targetUser.role === 'SUPER_ADMIN' || targetUser.role === 'BRANCH_ADMIN') {
    throw new AppError(
      'Insufficient permissions to manage administrative accounts',
      403,
      'FORBIDDEN',
    );
  }

  const targetBranchIds = new Set<string>();
  if (targetUser.primaryBranchId) {
    targetBranchIds.add(targetUser.primaryBranchId);
  }
  for (const access of targetUser.branchAccesses) {
    targetBranchIds.add(access.branchId);
  }

  const sharesBranch = Array.from(targetBranchIds).some(
    (branchId) =>
      actor.allowedBranchIds.includes(branchId) || actor.branchId === branchId,
  );

  if (!sharesBranch) {
    throw new AppError(
      'Access restricted to users in your assigned branches',
      403,
      'BRANCH_ACCESS_DENIED',
    );
  }
}

export async function listUsersService(
  actor: AuthUser,
  query: ListUsersQuery,
) {
  if (actor.role === 'SUPER_ADMIN') {
    return findUsers({
      branchIds: query.branchId ? [query.branchId] : undefined,
      role: query.role,
      isActive: query.isActive,
      search: query.search,
    });
  }

  if (query.branchId) {
    ensureActorCanManageBranches(actor, [query.branchId]);
  }

  const scopedBranchIds = query.branchId
    ? [query.branchId]
    : actor.allowedBranchIds.length > 0
      ? actor.allowedBranchIds
      : actor.branchId
        ? [actor.branchId]
        : [];

  return findUsers({
    branchIds: scopedBranchIds,
    excludeSuperAdmin: true,
    role: query.role,
    isActive: query.isActive,
    search: query.search,
  });
}

export async function createUserService(
  actor: AuthUser,
  input: CreateUserInput,
  ctx: RequestContext,
) {
  if (
    actor.role !== 'SUPER_ADMIN' &&
    !BRANCH_ADMIN_ASSIGNABLE_ROLES.includes(input.role)
  ) {
    throw new AppError(
      'You are not authorized to create accounts with this role',
      403,
      'PRIVILEGE_ESCALATION_DENIED',
    );
  }

  const requestedBranchIds = Array.from(
    new Set([
      ...(input.branchIds ?? []),
      ...(input.primaryBranchId ? [input.primaryBranchId] : []),
    ]),
  );

  ensureActorCanManageBranches(actor, requestedBranchIds);

  const existing = await findUserByEmail(input.email);
  if (existing) {
    throw new AppError(
      'An account with this email already exists',
      409,
      'EMAIL_ALREADY_EXISTS',
    );
  }

  const passwordHash = await hashPassword(input.password);
  const primaryBranchId =
    input.primaryBranchId ?? requestedBranchIds[0] ?? null;

  const created = await createUserWithBranches({
    email: input.email,
    passwordHash,
    fullName: input.fullName,
    phone: input.phone,
    role: input.role,
    primaryBranchId,
    branchIds: requestedBranchIds,
  });

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: primaryBranchId ?? actor.branchId,
    action: 'USER_CREATED',
    resourceType: 'USER',
    resourceId: created.id,
    metadata: { assignedRole: created.role, branchCount: requestedBranchIds.length },
    ...ctx,
  });

  return created;
}

export async function updateUserService(
  actor: AuthUser,
  targetUserId: string,
  input: UpdateUserInput,
  ctx: RequestContext,
) {
  const targetUser = await findUserByIdWithBranches(targetUserId);
  if (!targetUser) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  ensureActorCanManageTargetUser(actor, targetUser);

  if (input.primaryBranchId) {
    ensureActorCanManageBranches(actor, [input.primaryBranchId]);
  }

  const updated = await updateUserDetails(targetUserId, input);

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: actor.branchId,
    action: 'USER_UPDATED',
    resourceType: 'USER',
    resourceId: targetUserId,
    ...ctx,
  });

  return updated;
}

export async function assignRoleService(
  actor: AuthUser,
  targetUserId: string,
  input: AssignRoleInput,
  ctx: RequestContext,
) {
  if (actor.userId === targetUserId) {
    throw new AppError(
      'You cannot modify your own role',
      403,
      'SELF_ROLE_CHANGE_DENIED',
    );
  }

  const targetUser = await findUserByIdWithBranches(targetUserId);
  if (!targetUser) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  ensureActorCanManageTargetUser(actor, targetUser);

  if (
    actor.role !== 'SUPER_ADMIN' &&
    !BRANCH_ADMIN_ASSIGNABLE_ROLES.includes(input.role)
  ) {
    throw new AppError(
      'You are not authorized to assign this role',
      403,
      'PRIVILEGE_ESCALATION_DENIED',
    );
  }

  const updated = await updateUserRoleRecord(targetUserId, input.role);

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: actor.branchId,
    action: 'USER_ROLE_ASSIGNED',
    resourceType: 'USER',
    resourceId: targetUserId,
    metadata: { previousRole: targetUser.role, newRole: input.role },
    ...ctx,
  });

  return updated;
}

export async function assignBranchesService(
  actor: AuthUser,
  targetUserId: string,
  input: AssignBranchesInput,
  ctx: RequestContext,
) {
  const targetUser = await findUserByIdWithBranches(targetUserId);
  if (!targetUser) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  ensureActorCanManageTargetUser(actor, targetUser);

  const uniqueBranchIds = Array.from(new Set(input.branchIds));
  ensureActorCanManageBranches(actor, uniqueBranchIds);

  if (
    input.primaryBranchId &&
    !uniqueBranchIds.includes(input.primaryBranchId)
  ) {
    throw new AppError(
      'Primary branch must be included in assigned branchIds',
      400,
      'INVALID_PRIMARY_BRANCH',
    );
  }

  const updated = await replaceUserBranchAccess({
    userId: targetUserId,
    branchIds: uniqueBranchIds,
    primaryBranchId: input.primaryBranchId ?? uniqueBranchIds[0],
  });

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: actor.branchId,
    action: 'USER_BRANCH_ACCESS_UPDATED',
    resourceType: 'USER',
    resourceId: targetUserId,
    metadata: { branchIds: uniqueBranchIds },
    ...ctx,
  });

  return updated;
}

export async function updateStatusService(
  actor: AuthUser,
  targetUserId: string,
  input: UpdateStatusInput,
  ctx: RequestContext,
) {
  if (actor.userId === targetUserId && !input.isActive) {
    throw new AppError(
      'You cannot deactivate your own account',
      403,
      'SELF_DEACTIVATION_DENIED',
    );
  }

  const targetUser = await findUserByIdWithBranches(targetUserId);
  if (!targetUser) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  ensureActorCanManageTargetUser(actor, targetUser);

  const updated = await updateUserStatusAndSessions(
    targetUserId,
    input.isActive,
  );

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: actor.branchId,
    action: input.isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
    resourceType: 'USER',
    resourceId: targetUserId,
    ...ctx,
  });

  return updated;
}

export async function listAuthorizedBranchesService(actor: AuthUser) {
  if (actor.role === 'SUPER_ADMIN') {
    return findActiveBranches();
  }
  const branchIds =
    actor.allowedBranchIds.length > 0
      ? actor.allowedBranchIds
      : actor.branchId
        ? [actor.branchId]
        : [];
  if (branchIds.length === 0) return [];
  return findActiveBranches(branchIds);
}

export async function getScopedPatientIdentityService(
  actor: AuthUser,
  patientId: string,
) {
  const patient = await findPatientAccessRecord(patientId);
  if (!patient) {
    throw new AppError('Patient record not found', 404, 'PATIENT_NOT_FOUND');
  }

  if (actor.role === 'PATIENT') {
    if (patient.userId !== actor.userId) {
      throw new AppError(
        'Patients may only access their own records',
        403,
        'FORBIDDEN',
      );
    }
    return {
      id: patient.id,
      mrn: patient.mrn,
      fullName: patient.fullName,
      registeredBranchId: patient.registeredBranchId,
    };
  }

  if (actor.role === 'SUPER_ADMIN') {
    return {
      id: patient.id,
      mrn: patient.mrn,
      fullName: patient.fullName,
      registeredBranchId: patient.registeredBranchId,
    };
  }

  const patientBranchIds = new Set<string>([
    patient.registeredBranchId,
    ...patient.branchProfiles.map((p) => p.branchId),
  ]);

  const hasBranchAccess = Array.from(patientBranchIds).some(
    (branchId) =>
      actor.allowedBranchIds.includes(branchId) || actor.branchId === branchId,
  );

  if (!hasBranchAccess) {
    throw new AppError(
      'Access restricted to patients in your assigned branches',
      403,
      'BRANCH_ACCESS_DENIED',
    );
  }

  return {
    id: patient.id,
    mrn: patient.mrn,
    fullName: patient.fullName,
    registeredBranchId: patient.registeredBranchId,
  };
}
