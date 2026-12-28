import type { UserRole } from '../types/auth.types.js';

export const PERMISSIONS = [
  'users:read',
  'users:create',
  'users:update',
  'users:assign_role',
  'users:assign_branch',
  'users:manage_status',
  'branches:read',
  'branches:manage',
  'patients:read_branch',
  'patients:read_own',
  'patients:create',
  'patients:update',
  'schedules:read_branch',
  'schedules:manage_own',
  'schedules:manage_branch',
  'diagnostics:read_branch',
  'diagnostics:process',
  'audit:read',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  SUPER_ADMIN: PERMISSIONS,
  BRANCH_ADMIN: [
    'users:read',
    'users:create',
    'users:update',
    'users:assign_role',
    'users:assign_branch',
    'users:manage_status',
    'branches:read',
    'patients:read_branch',
    'patients:create',
    'patients:update',
    'schedules:read_branch',
    'schedules:manage_branch',
    'diagnostics:read_branch',
    'audit:read',
  ],
  RECEPTIONIST: [
    'branches:read',
    'patients:read_branch',
    'patients:create',
    'patients:update',
    'schedules:read_branch',
  ],
  DOCTOR: [
    'branches:read',
    'patients:read_branch',
    'schedules:read_branch',
    'schedules:manage_own',
    'diagnostics:read_branch',
  ],
  LAB_TECHNICIAN: [
    'branches:read',
    'diagnostics:read_branch',
    'diagnostics:process',
  ],
  PATIENT: ['patients:read_own'],
};

export function getPermissionsForRole(role: UserRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

export function roleHasPermissions(
  role: UserRole,
  required: readonly Permission[],
): boolean {
  const granted = ROLE_PERMISSIONS[role];
  return required.every((permission) => granted.includes(permission));
}
