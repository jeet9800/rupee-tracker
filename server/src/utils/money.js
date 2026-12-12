export function isValidPositiveInt(value) {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

export function isValidNonNegativeInt(value) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/**
 * Splits a positive integer amount equally across `count` participants.
 * Any remainder (amount % count) is distributed 1 minor unit at a time
 * to the first participants so the sum equals `amount` exactly.
 */
export function splitEqualInt(amount, count) {
  const base = Math.floor(amount / count);
  const remainder = amount % count;
  return Array.from({ length: count }, (_, idx) => (idx < remainder ? base + 1 : base));
}
