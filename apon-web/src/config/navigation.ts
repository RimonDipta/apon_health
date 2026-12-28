import type { LucideIcon } from 'lucide-react';
import {
  BarChart3,
  Building2,
  CalendarClock,
  CreditCard,
  FlaskConical,
  LayoutDashboard,
  ListOrdered,
  ShieldCheck,
  Stethoscope,
  Users,
} from 'lucide-react';
import type { UserRole } from '@/types/auth';

export type NavSection =
  | 'workspace'
  | 'patient_operations'
  | 'clinical_operations'
  | 'finance'
  | 'management';

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  section: NavSection;
  roles: UserRole[];
}

export const NAVIGATION_ITEMS: NavItem[] = [
  {
    label: 'Overview',
    href: '/dashboard',
    icon: LayoutDashboard,
    section: 'workspace',
    roles: [
      'SUPER_ADMIN',
      'BRANCH_ADMIN',
      'RECEPTIONIST',
      'DOCTOR',
      'LAB_TECHNICIAN',
      'PATIENT',
    ],
  },
  {
    label: 'Patients',
    href: '/patients',
    icon: Users,
    section: 'patient_operations',
    roles: [
      'SUPER_ADMIN',
      'BRANCH_ADMIN',
      'RECEPTIONIST',
      'DOCTOR',
      'LAB_TECHNICIAN',
    ],
  },
  {
    label: 'Appointments',
    href: '/appointments',
    icon: CalendarClock,
    section: 'patient_operations',
    roles: ['SUPER_ADMIN', 'BRANCH_ADMIN', 'RECEPTIONIST', 'DOCTOR', 'PATIENT'],
  },
  {
    label: 'Queue',
    href: '/queue',
    icon: ListOrdered,
    section: 'patient_operations',
    roles: ['SUPER_ADMIN', 'BRANCH_ADMIN', 'RECEPTIONIST', 'DOCTOR', 'PATIENT'],
  },
  {
    label: 'Doctors',
    href: '/doctors',
    icon: Stethoscope,
    section: 'clinical_operations',
    roles: ['SUPER_ADMIN', 'BRANCH_ADMIN', 'RECEPTIONIST', 'DOCTOR'],
  },
  {
    label: 'Diagnostics',
    href: '/diagnostics',
    icon: FlaskConical,
    section: 'clinical_operations',
    roles: [
      'SUPER_ADMIN',
      'BRANCH_ADMIN',
      'DOCTOR',
      'LAB_TECHNICIAN',
      'PATIENT',
    ],
  },
  {
    label: 'Billing & Payments',
    href: '/billing',
    icon: CreditCard,
    section: 'finance',
    roles: ['SUPER_ADMIN', 'BRANCH_ADMIN', 'RECEPTIONIST', 'PATIENT'],
  },
  {
    label: 'Analytics',
    href: '/reports',
    icon: BarChart3,
    section: 'management',
    roles: ['SUPER_ADMIN', 'BRANCH_ADMIN', 'DOCTOR'],
  },
  {
    label: 'Audit Logs',
    href: '/audit',
    icon: ShieldCheck,
    section: 'management',
    roles: ['SUPER_ADMIN', 'BRANCH_ADMIN'],
  },
  {
    label: 'Settings',
    href: '/settings',
    icon: Building2,
    section: 'management',
    roles: ['SUPER_ADMIN', 'BRANCH_ADMIN'],
  },
];

export const SECTION_LABELS: Record<NavSection, string> = {
  workspace: 'Workspace',
  patient_operations: 'Patient Operations',
  clinical_operations: 'Clinical Operations',
  finance: 'Finance',
  management: 'Management',
};
