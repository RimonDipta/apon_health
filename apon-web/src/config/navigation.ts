import type { LucideIcon } from 'lucide-react';
import {
  Activity,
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

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  section: 'operations' | 'clinical' | 'administration';
  roles: UserRole[];
}

export const NAVIGATION_ITEMS: NavItem[] = [
  {
    label: 'Overview',
    href: '/dashboard',
    icon: LayoutDashboard,
    section: 'operations',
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
    label: 'Appointments',
    href: '/appointments',
    icon: CalendarClock,
    section: 'operations',
    roles: ['SUPER_ADMIN', 'BRANCH_ADMIN', 'RECEPTIONIST', 'DOCTOR', 'PATIENT'],
  },
  {
    label: 'Queue',
    href: '/queue',
    icon: ListOrdered,
    section: 'operations',
    roles: ['SUPER_ADMIN', 'BRANCH_ADMIN', 'RECEPTIONIST', 'DOCTOR'],
  },
  {
    label: 'Patients',
    href: '/patients',
    icon: Users,
    section: 'clinical',
    roles: [
      'SUPER_ADMIN',
      'BRANCH_ADMIN',
      'RECEPTIONIST',
      'DOCTOR',
      'LAB_TECHNICIAN',
    ],
  },
  {
    label: 'Doctors',
    href: '/doctors',
    icon: Stethoscope,
    section: 'clinical',
    roles: ['SUPER_ADMIN', 'BRANCH_ADMIN', 'RECEPTIONIST'],
  },
  {
    label: 'Diagnostics',
    href: '/diagnostics',
    icon: FlaskConical,
    section: 'clinical',
    roles: [
      'SUPER_ADMIN',
      'BRANCH_ADMIN',
      'DOCTOR',
      'LAB_TECHNICIAN',
      'PATIENT',
    ],
  },
  {
    label: 'Billing',
    href: '/billing',
    icon: CreditCard,
    section: 'administration',
    roles: ['SUPER_ADMIN', 'BRANCH_ADMIN', 'RECEPTIONIST', 'PATIENT'],
  },
  {
    label: 'Reports',
    href: '/reports',
    icon: BarChart3,
    section: 'administration',
    roles: ['SUPER_ADMIN', 'BRANCH_ADMIN', 'DOCTOR'],
  },
  {
    label: 'Audit Activity',
    href: '/audit',
    icon: ShieldCheck,
    section: 'administration',
    roles: ['SUPER_ADMIN', 'BRANCH_ADMIN'],
  },
  {
    label: 'Branch Settings',
    href: '/settings',
    icon: Building2,
    section: 'administration',
    roles: ['SUPER_ADMIN', 'BRANCH_ADMIN'],
  },
];

export const SECTION_LABELS: Record<NavItem['section'], string> = {
  operations: 'Operations',
  clinical: 'Clinical',
  administration: 'Administration',
};

export { Activity };
