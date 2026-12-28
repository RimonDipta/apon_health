export type UserRole =
  | 'SUPER_ADMIN'
  | 'BRANCH_ADMIN'
  | 'RECEPTIONIST'
  | 'DOCTOR'
  | 'LAB_TECHNICIAN'
  | 'PATIENT';

export interface BranchContext {
  id: string;
  code: string;
  name: string;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  phone?: string | null;
  role: UserRole;
  isActive: boolean;
  primaryBranch: BranchContext | null;
  allowedBranches: BranchContext[];
  permissions: string[];
}

export const ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: 'Super Admin',
  BRANCH_ADMIN: 'Branch Admin',
  RECEPTIONIST: 'Receptionist',
  DOCTOR: 'Doctor',
  LAB_TECHNICIAN: 'Lab Technician',
  PATIENT: 'Patient',
};
