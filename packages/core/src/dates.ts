import type { Posting } from './index.js';

/** Full calendar date only; no default year, secondary date, or local timezone. */
export function parseFullDate(text: string): string | null {
  const match = text.match(/^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})$/);
  if (!match) return null;
  const [, year, , month, day] = match;
  const iso = `${year}-${month!.padStart(2, '0')}-${day!.padStart(2, '0')}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) &&
    date.toISOString().slice(0, 10) === iso
    ? iso
    : null;
}

/** Resolve a header date only from an explicit year; never consult the clock. */
export function parseTransactionDate(
  text: string,
  defaultYear?: string,
): string | null {
  if (/^\d{4}[-/.]/.test(text)) return parseFullDate(text);
  const partial = text.match(/^(\d{1,2})([-/.])(\d{1,2})$/);
  return partial && defaultYear
    ? parseFullDate(
        `${defaultYear}${partial[2]}${partial[1]}${partial[2]}${partial[3]}`,
      )
    : null;
}

export function effectivePostingDate(
  posting: Pick<Posting, 'date'>,
  transactionDate: string,
): string {
  return posting.date ?? transactionDate;
}

export function hasPostingDateSyntax(comment: string): boolean {
  return /\bdate2?\s*:|\[(?:\s*=|\d)/i.test(comment);
}

/** Match optional secondary dates without interpreting status, codes or descriptions. */
export const transactionHeader =
  /^((?:\d{4}[-/.])?\d{1,2}[-/.]\d{1,2})(?:=((?:\d{4}[-/.])?\d{1,2}[-/.]\d{1,2}))?(?:\s+([\s\S]*))?$/;

interface PostingDates {
  date?: string;
  date2?: string;
  error?: string;
}

/** Validate every marker, retaining the first value of each kind in source order. */
export function parsePostingDateComment(
  comment: string,
  transactionDate: string,
): PostingDates {
  const result: PostingDates = {};
  const year = transactionDate.slice(0, 4);
  const invalid = {
    error:
      'Invalid posting date. Use [M/D], [=DATE], [DATE=DATE2] or lowercase date: and date2: tags with valid calendar dates.',
  };
  let inTag = false;
  const markers =
    /[,:]|\[(?=\d|\s*=)([^\]]*\]?)|\b(date2?\s*:)\s*([^\s,;[]*)/gi;
  for (const marker of comment.matchAll(markers)) {
    // A previous tag's value continues until the next comma. In particular,
    // "project:tea date:2/1" must not silently change the reporting date.
    // Leading colons are separators. Only a colon after a name starts
    // a value, and further colons cannot end that value.
    const boundary = !marker.index || /[\s,:]/.test(comment[marker.index - 1]!);
    if (marker[0] === ',') {
      inTag = false;
      continue;
    }
    if (marker[0] === ':') {
      if (!boundary) inTag = true;
      continue;
    }
    const [, bracket, tag, value] = marker;
    let first: string | undefined;
    let second: string | undefined;
    if (bracket !== undefined) {
      // A digit-only note such as [28] is not a partial date in hledger.
      if (/^\d+\]$/.test(bracket)) continue;
      if (!bracket.endsWith(']')) return invalid;
      const fields = bracket.slice(0, -1).split('=');
      if (fields.length > 2) return invalid;
      first = fields[0] || undefined;
      second = fields[1];
    } else {
      if (inTag || !boundary) return invalid;
      inTag = true;
      // An adjacent bracket starts a separate date marker. Keep rejecting
      // arbitrary suffixes instead of truncating a malformed tag value.
      const end = marker.index + marker[0].length;
      if (comment[end] === '[' && !/^\[(?:\d|\s*=)/.test(comment.slice(end)))
        return invalid;
      if (tag === 'date:') first = value;
      else if (tag === 'date2:') second = value;
      else return invalid;
    }
    const primary =
      first === undefined ? undefined : parseTransactionDate(first, year);
    if (primary === null) return invalid;
    if (primary) result.date ??= primary;
    // A combined bracket inherits its own primary year. Standalone markers
    // always use the transaction year, even after a different posting date.
    if (second !== undefined) {
      const secondary = parseTransactionDate(
        second,
        primary?.slice(0, 4) ?? year,
      );
      if (!secondary) return invalid;
      result.date2 ??= secondary;
    }
  }
  return result;
}
