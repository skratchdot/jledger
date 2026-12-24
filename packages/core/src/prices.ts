import {
  parseAmount,
  parseCommodityFormat,
  type AmountContext,
} from './amounts.js';
import { parseFullDate, parseTransactionDate } from './dates.js';
import {
  assertValid,
  type Amount,
  type Journal,
  type Location,
} from './index.js';

export interface MarketPrice {
  date: string;
  time?: string;
  commodity: string;
  amount: Amount;
  source: Location;
  fallbackYear?: string;
}

export function parseMarketPrice(
  text: string,
  source: Location,
  context: AmountContext,
  year?: string,
  localYear?: string,
): MarketPrice | null {
  const fields =
    /^P\s+(\S+)\s+(?:(\d{2}:\d{2}(?::\d{2})?)\s+)?("[^"]*"|[^"\s]+)\s+(.+)$/u.exec(
      text,
    );
  if (!fields) return null;
  const [, day, time, base, quote] = fields;
  const date = parseTransactionDate(day!, year ?? localYear);
  if (!date || (time && !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time)))
    return null;
  // Numeric commodity names require quotes. Never treat a format sample as a base symbol.
  if (!base!.startsWith('"') && /\d/.test(base!)) return null;
  const symbol = parseCommodityFormat(base!, context);
  const amount = parseAmount(quote!, context);
  if (!symbol || !amount) return null;
  return {
    date,
    ...(time ? { time } : {}),
    commodity: symbol.commodity,
    amount,
    source,
    ...(!year && localYear && !parseFullDate(day!)
      ? { fallbackYear: localYear }
      : {}),
  };
}

/** Direct journal quotes only. Same-day ties use expanded source order,
 * independent of time, matching hledger's daily valuation. */
export function createPriceLookup(journal: Journal) {
  assertValid(journal);
  const prices = new Map<string, Map<string, MarketPrice[]>>();
  for (const price of journal.prices) {
    const quotes =
      prices.get(price.commodity) ?? new Map<string, MarketPrice[]>();
    const series = quotes.get(price.amount.commodity) ?? [];
    series.push(price);
    quotes.set(price.amount.commodity, series);
    prices.set(price.commodity, quotes);
  }
  for (const quotes of prices.values())
    for (const series of quotes.values())
      series.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return (
    base: string,
    quote: string,
    asOf: string,
  ): MarketPrice | undefined => {
    if (parseFullDate(asOf) !== asOf)
      throw new RangeError('Use a calendar date in YYYY-MM-DD format.');
    const series = prices.get(base)?.get(quote);
    if (!series) return undefined;
    let low = 0,
      high = series.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (series[mid]!.date <= asOf) low = mid + 1;
      else high = mid;
    }
    return series[low - 1];
  };
}
