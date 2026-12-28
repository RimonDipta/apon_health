import type { Gender } from '@prisma/client';
import type { AuthUser } from '../../types/auth.types.js';
import { AppError } from '../../utils/AppError.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import type { RequestContext } from '../auth/auth.service.js';
import {
  createPatientRecord,
  findDuplicatePatient,
  findPatientByUserId,
  findPatientDetailById,
  searchPatientsRecords,
  updatePatientRecord,
  upsertPatientBranchProfile,
} from './patients.repository.js';
import type {
  LinkBranchInput,
  RegisterPatientInput,
  SearchPatientsQuery,
  UpdatePatientInput,
} from './patients.schema.js';

function resolveTargetBranchId(
  actor: AuthUser,
  requestedBranchId?: string,
): string {
  const branchId = requestedBranchId ?? actor.branchId ?? actor.allowedBranchIds[0];
  if (!branchId) {
    throw new AppError('Branch context is required', 400, 'BRANCH_REQUIRED');
  }

  if (actor.role !== 'SUPER_ADMIN') {
    const allowed =
      actor.allowedBranchIds.includes(branchId) || actor.branchId === branchId;
    if (!allowed) {
      throw new AppError(
        'Access restricted to your assigned branch',
        403,
        'BRANCH_ACCESS_DENIED',
      );
    }
  }

  return branchId;
}

function ensureStaffCanAccessPatient(
  actor: AuthUser,
  patient: NonNullable<Awaited<ReturnType<typeof findPatientDetailById>>>,
): void {
  if (actor.role === 'SUPER_ADMIN') return;

  if (actor.role === 'PATIENT') {
    if (patient.userId !== actor.userId) {
      throw new AppError(
        'Patients may only access their own records',
        403,
        'FORBIDDEN',
      );
    }
    return;
  }

  const patientBranches = new Set<string>([
    patient.registeredBranchId,
    ...patient.branchProfiles.map((p) => p.branchId),
  ]);

  const hasAccess = Array.from(patientBranches).some(
    (b) => actor.allowedBranchIds.includes(b) || actor.branchId === b,
  );

  if (!hasAccess) {
    throw new AppError(
      'Access restricted to patients in your assigned branches',
      403,
      'BRANCH_ACCESS_DENIED',
    );
  }
}

export async function listPatientsService(
  actor: AuthUser,
  query: SearchPatientsQuery,
) {
  if (actor.role === 'PATIENT') {
    const selfPatient = await findPatientByUserId(actor.userId);
    return {
      items: selfPatient ? [selfPatient] : [],
      total: selfPatient ? 1 : 0,
      page: 1,
      limit: query.limit,
    };
  }

  let branchIds: string[] | undefined;
  if (actor.role === 'SUPER_ADMIN') {
    branchIds = query.branchId ? [query.branchId] : undefined;
  } else {
    if (query.branchId) {
      resolveTargetBranchId(actor, query.branchId);
      branchIds = [query.branchId];
    } else {
      branchIds =
        actor.allowedBranchIds.length > 0
          ? actor.allowedBranchIds
          : actor.branchId
            ? [actor.branchId]
            : [];
    }
  }

  const skip = (query.page - 1) * query.limit;
  const { items, total } = await searchPatientsRecords({
    branchIds,
    search: query.search,
    skip,
    take: query.limit,
  });

  return { items, total, page: query.page, limit: query.limit };
}

export async function getPatientByIdService(actor: AuthUser, id: string) {
  const patient = await findPatientDetailById(id);
  if (!patient) {
    throw new AppError('Patient not found', 404, 'PATIENT_NOT_FOUND');
  }
  ensureStaffCanAccessPatient(actor, patient);
  return patient;
}

export async function registerPatientService(
  actor: AuthUser,
  input: RegisterPatientInput,
  ctx: RequestContext,
) {
  const branchId = resolveTargetBranchId(actor, input.branchId);
  const dateOfBirth = new Date(`${input.dateOfBirth}T00:00:00.000Z`);

  const duplicate = await findDuplicatePatient({
    phone: input.phone,
    dateOfBirth,
    fullName: input.fullName,
  });

  if (duplicate) {
    throw new AppError(
      `A patient record already exists (${duplicate.mrn}). Link this patient to your branch instead of creating a duplicate.`,
      409,
      'DUPLICATE_PATIENT',
      { existingPatientId: duplicate.id, existingMrn: duplicate.mrn },
    );
  }

  const created = await createPatientRecord({
    registeredBranchId: branchId,
    fullName: input.fullName,
    dateOfBirth,
    gender: input.gender as Gender,
    phone: input.phone,
    email: input.email ? input.email : null,
    address: input.address ?? null,
    bloodGroup: input.bloodGroup ?? null,
    emergencyContactName: input.emergencyContactName ?? null,
    emergencyContactPhone: input.emergencyContactPhone ?? null,
  });

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId,
    action: 'PATIENT_REGISTERED',
    resourceType: 'PATIENT',
    resourceId: created.id,
    metadata: { mrn: created.mrn },
    ...ctx,
  });

  return created;
}

export async function updatePatientService(
  actor: AuthUser,
  id: string,
  input: UpdatePatientInput,
  ctx: RequestContext,
) {
  const existing = await findPatientDetailById(id);
  if (!existing) {
    throw new AppError('Patient not found', 404, 'PATIENT_NOT_FOUND');
  }

  ensureStaffCanAccessPatient(actor, existing);

  const updated = await updatePatientRecord(id, {
    ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
    ...(input.phone !== undefined ? { phone: input.phone } : {}),
    ...(input.email !== undefined
      ? { email: input.email === '' ? null : input.email }
      : {}),
    ...(input.address !== undefined ? { address: input.address } : {}),
    ...(input.bloodGroup !== undefined ? { bloodGroup: input.bloodGroup } : {}),
    ...(input.emergencyContactName !== undefined
      ? { emergencyContactName: input.emergencyContactName }
      : {}),
    ...(input.emergencyContactPhone !== undefined
      ? { emergencyContactPhone: input.emergencyContactPhone }
      : {}),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
  });

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId: actor.branchId ?? existing.registeredBranchId,
    action: 'PATIENT_UPDATED',
    resourceType: 'PATIENT',
    resourceId: id,
    ...ctx,
  });

  return updated;
}

export async function linkPatientBranchService(
  actor: AuthUser,
  id: string,
  input: LinkBranchInput,
  ctx: RequestContext,
) {
  const existing = await findPatientDetailById(id);
  if (!existing) {
    throw new AppError('Patient not found', 404, 'PATIENT_NOT_FOUND');
  }

  const branchId = resolveTargetBranchId(actor, input.branchId);
  const updated = await upsertPatientBranchProfile({
    patientId: id,
    branchId,
    notes: input.notes,
  });

  await recordAuditEvent({
    actorUserId: actor.userId,
    actorRole: actor.role,
    branchId,
    action: 'PATIENT_BRANCH_LINKED',
    resourceType: 'PATIENT',
    resourceId: id,
    ...ctx,
  });

  return updated;
}
