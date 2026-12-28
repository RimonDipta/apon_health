export const USER_ROLES = [
  'SUPER_ADMIN',
  'BRANCH_ADMIN',
  'RECEPTIONIST',
  'DOCTOR',
  'LAB_TECHNICIAN',
  'PATIENT',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export interface AuthUser {
  userId: string;
  role: UserRole;
  branchId: string | null;
  allowedBranchIds: string[];
  sessionId?: string;
}
