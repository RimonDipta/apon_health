import { describe, expect, it } from 'vitest';
import { formatBdt, formatStatusLabel } from './format';

describe('formatStatusLabel', () => {
  it('formats known compound healthcare statuses cleanly', () => {
    expect(formatStatusLabel('PARTIALLY_PAID')).toBe('Partially Paid');
    expect(formatStatusLabel('SAMPLE_COLLECTED')).toBe('Sample Collected');
    expect(formatStatusLabel('PENDING_APPROVAL')).toBe('Pending Approval');
    expect(formatStatusLabel('IN_CONSULTATION')).toBe('In Consultation');
    expect(formatStatusLabel('NO_SHOW')).toBe('No Show');
  });

  it('formats generic uppercase enums to title case', () => {
    expect(formatStatusLabel('CONFIRMED')).toBe('Confirmed');
    expect(formatStatusLabel('WAITING')).toBe('Waiting');
    expect(formatStatusLabel(null)).toBe('—');
  });
});

describe('formatBdt', () => {
  it('formats BDT currency values with 2 decimal places', () => {
    expect(formatBdt(1650)).toBe('BDT 1,650.00');
    expect(formatBdt('650')).toBe('BDT 650.00');
    expect(formatBdt(undefined)).toBe('BDT 0.00');
  });
});
