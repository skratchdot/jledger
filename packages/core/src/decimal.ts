/** Exact decimal addition. Quantities cross JSON boundaries as strings, never floats. */
function parts(value: string): [bigint, number] {
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(value))
    throw new Error(`Invalid decimal: ${value}`);
  const [whole = '0', fraction = ''] = value.replace(/^\+/, '').split('.');
  return [BigInt(whole + fraction), fraction.length];
}

export function add(a: string, b: string): string {
  const [left, ls] = parts(a);
  const [right, rs] = parts(b);
  const scale = Math.max(ls, rs);
  const sum =
    left * 10n ** BigInt(scale - ls) + right * 10n ** BigInt(scale - rs);
  return formatDecimal(sum, scale);
}

/** Retain the full product scale, including trailing zeroes. */
export function multiply(a: string, b: string): string {
  const [left, ls] = parts(a);
  const [right, rs] = parts(b);
  return formatDecimal(left * right, ls + rs);
}

function formatDecimal(coefficient: bigint, scale: number): string {
  const digits = (coefficient < 0n ? -coefficient : coefficient)
    .toString()
    .padStart(scale + 1, '0');
  const result = scale
    ? `${digits.slice(0, -scale)}.${digits.slice(-scale)}`
    : digits;
  return `${coefficient < 0n ? '-' : ''}${result}`;
}

export function negate(value: string): string {
  return add(
    '0',
    value.startsWith('-') ? value.slice(1) : `-${value.replace(/^\+/, '')}`,
  );
}
export function isZero(value: string): boolean {
  return parts(value)[0] === 0n;
}

/** Compare exact decimal quantities numerically, independently of their scale. */
export function compare(a: string, b: string): -1 | 0 | 1 {
  const [left, ls] = parts(a);
  const [right, rs] = parts(b);
  const scale = Math.max(ls, rs);
  const alignedLeft = left * 10n ** BigInt(scale - ls);
  const alignedRight = right * 10n ** BigInt(scale - rs);
  return alignedLeft < alignedRight ? -1 : alignedLeft > alignedRight ? 1 : 0;
}

/** hledger prints inferred unit prices at up to ten decimal places in
 * the exchange corpus. Accept only exact ratios within that precision. */
export function exactUnitPrice(total: string, units: string): string | null {
  const [n, ns] = parts(total);
  const [d, ds] = parts(units);
  if (!d) return null;
  const scale = 10;
  const numerator = n * 10n ** BigInt(scale + ds);
  const denominator = d * 10n ** BigInt(ns);
  if (numerator % denominator) return null;
  const price = numerator / denominator;
  return formatDecimal(price < 0n ? -price : price, scale)
    .replace(/0+$/, '')
    .replace(/\.$/, '');
}

/** Compare twice the absolute residual to one unit of the written precision. */
export function withinHalfUnit(residual: string, written: string): boolean {
  const [n, scale] = parts(residual);
  const [, precision] = parts(written);
  return (
    scale > precision &&
    (n < 0n ? -n : n) * 2n <= 10n ** BigInt(scale - precision)
  );
}

/** Display percentage rounded to tenths, ties away from zero. */
export function percentage(value: string, base: string): string | null {
  const [n, ns] = parts(value);
  const [d, ds] = parts(base);
  if (d <= 0n) return null;
  const numerator = (n < 0n ? -n : n) * 1000n * 10n ** BigInt(ds);
  const denominator = d * 10n ** BigInt(ns);
  const tenths = (numerator + denominator / 2n) / denominator;
  return formatDecimal(n < 0n ? -tenths : tenths, 1);
}
