const STATUS_OVERRIDES: Record<string, string> = {
  NO_SHOW: 'No Show',
  PARTIALLY_PAID: 'Partially Paid',
  SAMPLE_COLLECTED: 'Sample Collected',
  PENDING_APPROVAL: 'Pending Approval',
  IN_CONSULTATION: 'In Consultation',
  IN_PROGRESS: 'In Progress',
  CHECKED_IN: 'Checked In',
  MOBILE_BANKING: 'Mobile Banking',
  BANK_TRANSFER: 'Bank Transfer',
  SUPER_ADMIN: 'Super Admin',
  BRANCH_ADMIN: 'Branch Admin',
  LAB_TECHNICIAN: 'Lab Technician',
};

/**
 * Converts backend ALL_CAPS_UNDERSCORE enums into clean title-cased UI labels.
 */
export function formatStatusLabel(status: string | null | undefined): string {
  if (!status) return '—';
  const upper = status.toUpperCase();
  if (STATUS_OVERRIDES[upper]) {
    return STATUS_OVERRIDES[upper];
  }
  return upper
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Formats a numeric or string monetary value in BDT with 2 decimal places.
 */
export function formatBdt(value: string | number | undefined | null): string {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return 'BDT 0.00';
  return `BDT ${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
