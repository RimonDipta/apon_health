/**
 * Exact integer-paisa (1/100 BDT) helpers to avoid floating-point rounding errors.
 */
export function toPaisa(value: string | number): number {
  const str = typeof value === 'number' ? value.toFixed(2) : value.trim();
  const negative = str.startsWith('-');
  const clean = negative ? str.slice(1) : str;
  const [whole = '0', frac = ''] = clean.split('.');
  const paddedFrac = (frac + '00').slice(0, 2);
  const paisa = Number(whole) * 100 + Number(paddedFrac);
  return negative ? -paisa : paisa;
}

export function fromPaisa(paisa: number): string {
  const negative = paisa < 0;
  const abs = Math.abs(Math.trunc(paisa));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${negative ? '-' : ''}${whole}.${frac}`;
}
