/**
 * Formats integer minor units (paise/cents) for display without float arithmetic.
 */
export function formatMoney(
  minorUnits: number,
  currencySymbol = '₹',
  options: { compactWhole?: boolean } = {}
): string {
  const safeInt = Math.trunc(minorUnits);
  const isNegative = safeInt < 0;
  const abs = Math.abs(safeInt);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;

  const formattedWhole = whole.toLocaleString('en-IN');
  const showDecimals = !(options.compactWhole && frac === 0);
  const decimals = showDecimals ? `.${String(frac).padStart(2, '0')}` : '';

  return `${isNegative ? '-' : ''}${currencySymbol}${formattedWhole}${decimals}`;
}

/**
 * Parses a decimal string like "120.5" or "450" into integer minor units.
 * Returns null if invalid or <= 0 (unless allowZero is true).
 */
export function parseMajorToMinor(input: string, allowZero = false): number | null {
  const cleaned = input.trim();
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) {
    return null;
  }

  const [wholePart, fracPart = ''] = cleaned.split('.');
  const minor = Number(wholePart) * 100 + Number(fracPart.padEnd(2, '0'));
  if (!Number.isSafeInteger(minor)) return null;
  if (allowZero ? minor < 0 : minor <= 0) return null;
  return minor;
}

/**
 * Converts integer minor units to an editable input string (e.g. 12050 -> "120.50", 12000 -> "120").
 */
export function minorToInputString(minorUnits: number): string {
  const abs = Math.abs(Math.trunc(minorUnits));
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  return frac === 0 ? String(whole) : `${whole}.${String(frac).padStart(2, '0')}`;
}
