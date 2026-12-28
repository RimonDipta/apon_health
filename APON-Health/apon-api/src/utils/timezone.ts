export const BUSINESS_TIMEZONE = 'Asia/Dhaka';
export const DHAKA_OFFSET_MINUTES = 6 * 60;

/**
 * Converts a YYYY-MM-DD business date in Asia/Dhaka (+06:00) into UTC start/end bounds.
 */
export function getBusinessDayUtcBounds(dateStr: string): {
  startUtc: Date;
  endUtc: Date;
  dayOfWeek: number;
} {
  const startUtc = new Date(`${dateStr}T00:00:00.000+06:00`);
  const endUtc = new Date(startUtc.getTime() + 24 * 60 * 60 * 1000);
  const localMidnight = new Date(`${dateStr}T00:00:00.000Z`);
  return {
    startUtc,
    endUtc,
    dayOfWeek: localMidnight.getUTCDay(),
  };
}

/**
 * Builds a UTC Date from a YYYY-MM-DD business date and HH:MM time in Asia/Dhaka (+06:00).
 */
export function businessDateTimeToUtc(dateStr: string, timeHm: string): Date {
  return new Date(`${dateStr}T${timeHm}:00.000+06:00`);
}

/**
 * Formats a UTC Date as HH:MM in Asia/Dhaka.
 */
export function formatTimeInBusinessTz(date: Date): string {
  const shifted = new Date(date.getTime() + DHAKA_OFFSET_MINUTES * 60_000);
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getTodayBusinessDateString(): string {
  const shifted = new Date(Date.now() + DHAKA_OFFSET_MINUTES * 60_000);
  return shifted.toISOString().slice(0, 10);
}
