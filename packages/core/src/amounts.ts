import { add, exactUnitPrice, isZero, multiply, negate } from './decimal.js';
import type { Amount, Location, Posting } from './index.js';

export type DecimalMark = '.' | ',';
export interface CommodityFormat {
  decimalMark: DecimalMark;
}
export interface AmountContext {
  decimalMark?: DecimalMark;
  defaultCommodity?: string;
  defaultCommoditySource?: Location;
  defaultCommodityFormat?: CommodityFormat;
  commodityFormats?: ReadonlyMap<string, CommodityFormat>;
}
const commodity = '[\\p{L}][\\p{L}\\p{N}._-]*|[$€£]';
const symbol = new RegExp(`^(?:${commodity})$`, 'u');
const number = '[+-]?\\d(?:[\\d.,]*\\d)?';
// Backslashes are literal. Semicolons still delimit journal comments.
const quotedCommodity = '"[^";\\p{C}]*"';
const quotedSymbol = new RegExp(`^${quotedCommodity}$`, 'u');
const quotedPrefix = new RegExp(
  `^([+-]?)\\s*(${quotedCommodity})\\s*(${number})$`,
  'u',
);
const quotedSuffix = new RegExp(`^(${number})\\s*(${quotedCommodity})$`, 'u');
function quotedName(text: string): string | null {
  return quotedSymbol.test(text) ? text.slice(1, -1) : null;
}

/** Canonical display distinguishes literal names from amounts and syntax. */
export function formatCommodityName(text: string): string {
  if (!text || symbol.test(text)) return text;
  // A backslash never introduces an escape in the journal format.
  return /["\p{C}]/u.test(text) ? JSON.stringify(text) : '"' + text + '"';
}

// Compact names cannot contain digits or punctuation. Keep extended
// identifiers available when separated from the number by whitespace.
const compact = '[\\p{L}]+|[$€£]';
const compactPrefix = new RegExp(
  `^([+-]?)\\s*(${compact})\\s*(${number})$`,
  'u',
);
const compactSuffix = new RegExp(`^(${number})(${compact})$`, 'u');
const namedPrefix = new RegExp(`^(${commodity})\\s+(${number})$`, 'u');
const suffix = new RegExp(`^(${number})(?:\\s+(${commodity}))?$`, 'u');

function tokens(
  text: string,
): { quantity: string; commodity: string | undefined } | null {
  const quoted = text.match(quotedPrefix);
  if (quoted) {
    if (quoted[1] && /^[+-]/.test(quoted[3]!)) return null;
    const name = quotedName(quoted[2]!);
    return name === null
      ? null
      : { commodity: name, quantity: `${quoted[1]}${quoted[3]}` };
  }
  const quotedEnd = text.match(quotedSuffix);
  if (quotedEnd) {
    const name = quotedName(quotedEnd[2]!);
    return name === null ? null : { commodity: name, quantity: quotedEnd[1]! };
  }
  const prefix = text.match(compactPrefix);
  if (prefix) {
    if (prefix[1] && /^[+-]/.test(prefix[3]!)) return null;
    return { quantity: `${prefix[1]}${prefix[3]}`, commodity: prefix[2]! };
  }
  const named = text.match(namedPrefix);
  if (named?.[1]?.endsWith('-')) return null;
  if (named) return { commodity: named[1]!, quantity: named[2]! };
  const end = text.match(suffix) ?? text.match(compactSuffix);
  return end ? { quantity: end[1]!, commodity: end[2] } : null;
}

/** Explicit styles disambiguate one separator. Several separators carry
 * their own meaning: repeated grouping, optionally followed by a different
 * final decimal mark. An integer or grouped integer has no decimal mark. */
function readQuantity(
  text: string,
  commodity: string | undefined,
  context: AmountContext,
): { quantity: string; decimalMark?: DecimalMark } | null {
  const first = text.search(/[.,]/);
  if (first < 0) return { quantity: add('0', text) };
  if (/[.,]{2}/.test(text)) return null;
  const separator = text[first] as DecimalMark;
  const last = Math.max(text.lastIndexOf('.'), text.lastIndexOf(','));
  if (first === last) {
    // Resolve punctuation before assigning a default commodity to a bare
    // quantity. An explicit USD format need not match the USD fallback.
    const style =
      context.decimalMark ??
      context.commodityFormats?.get(commodity ?? '')?.decimalMark ??
      context.defaultCommodityFormat?.decimalMark;
    if (style && style !== separator)
      return { quantity: add('0', text.replace(separator, '')) };
    return {
      quantity: add('0', text.replace(',', '.')),
      decimalMark: separator,
    };
  }
  const other = separator === '.' ? ',' : '.';
  const decimal = text.indexOf(other);
  if (decimal < 0)
    return { quantity: add('0', text.replaceAll(separator, '')) };
  if (decimal !== last) return null;
  return {
    quantity: add('0', text.replaceAll(separator, '').replace(',', '.')),
    decimalMark: other,
  };
}

export function parseAmount(
  text: string,
  context: AmountContext = {},
): Amount | null {
  const amount = tokens(text);
  if (!amount) return null;
  const defaulted =
    amount.commodity === undefined && Boolean(context.defaultCommodity);
  const commodity = amount.commodity ?? context.defaultCommodity ?? '';
  const parsed = readQuantity(amount.quantity, amount.commodity, context);
  return !parsed
    ? null
    : {
        commodity,
        quantity: parsed.quantity,
        ...(defaulted && context.defaultCommoditySource
          ? { commoditySource: context.defaultCommoditySource }
          : {}),
      };
}

/** Find a posting operator without treating quoted commodity text as syntax. */
export function operatorIndex(text: string, operator: '=' | '@'): number {
  const start = text.indexOf(operator);
  if (start < 0 || !text.includes('"')) return start;
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '"') quoted = !quoted;
    if (!quoted && text[i] === operator) return i;
  }
  return -1;
}

export function parsePostingAmount(
  text: string,
  context: AmountContext,
): Pick<Posting, 'amount' | 'cost'> | null {
  const i = operatorIndex(text, '@');
  if (i >= 0) {
    const total = text[i + 1] === '@';
    const units = parseAmount(text.slice(0, i).trimEnd(), context);
    const price = parseAmount(
      text.slice(i + (total ? 2 : 1)).trimStart(),
      context,
    );
    if (!units || !price) return null;
    return {
      amount: units,
      cost: { kind: total ? 'total' : 'unit', amount: price },
    };
  }
  const amount = parseAmount(text, context);
  return amount ? { amount } : null;
}

/** hledger applies the units' sign to a total, even if the cost itself is signed. */
export function balancingAmount(
  amount: Amount,
  cost?: Posting['cost'],
): Amount {
  if (!cost) return amount;
  const { commodity, quantity } = cost.amount;
  return {
    commodity,
    quantity:
      cost.kind === 'unit'
        ? multiply(amount.quantity, quantity)
        : amount.quantity.startsWith('-')
          ? negate(quantity)
          : quantity,
  };
}

/** A bare commodity resets its parsing style; a numeric example declares an explicit mark. */
export function parseCommodityFormat(
  text: string,
  context: AmountContext,
): { commodity: string; format?: CommodityFormat; inherited?: boolean } | null {
  if (symbol.test(text) && !compactPrefix.test(text))
    return { commodity: text };
  const name = quotedName(text);
  if (name !== null) return { commodity: name };
  const sample = tokens(text);
  if (!sample || /^[+-]/.test(sample.quantity)) return null;
  const parsed = readQuantity(sample.quantity, sample.commodity, context);
  if (!parsed) return null;
  // A commodityless sample after D reuses both the existing symbol and
  // format. An explicit empty quoted name instead clears the default symbol.
  if (sample.commodity === undefined && context.defaultCommodityFormat)
    return {
      commodity: context.defaultCommodity ?? '',
      format: context.defaultCommodityFormat,
      inherited: true,
    };
  if (!parsed.decimalMark) return null;
  return {
    commodity: sample.commodity ?? '',
    format: { decimalMark: parsed.decimalMark },
  };
}

// Price the first nonzero net commodity in source order. A single posting can carry
// the exact total even when the unit price would have to be rounded.
export function inferExchange(
  group: (Pick<Posting, 'cost' | 'assignmentPart'> & {
    amount: Amount | null;
  })[],
  totals: Map<string, string>,
) {
  if (group.some((p) => p.cost || p.assignmentPart)) return false;
  // A transfer can cancel in a third commodity. Keep its postings and
  // assertions intact, but only price commodities with a residual.
  const residuals = [...totals].filter(([, quantity]) => !isZero(quantity));
  if (residuals.length !== 2) return false;
  const [[units, net], [commodity, other]] = residuals as [
    [string, string],
    [string, string],
  ];
  if (other.startsWith('-') === net.startsWith('-')) return false;
  const priced = group.filter((p) => p.amount?.commodity === units);
  const total = other.startsWith('-') ? negate(other) : other;
  const single = priced.length === 1;
  const quantity = single ? total : exactUnitPrice(total, net);
  if (quantity === null) return false;
  for (const p of priced)
    p.cost = {
      kind: single ? 'total' : 'unit',
      inferred: true,
      amount: { commodity, quantity },
    };
  return true;
}
