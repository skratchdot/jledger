import type { Location, Posting, Tag } from './index.js';
import { attachTags } from './tags.js';
import { parseFullDate } from './dates.js';
import { add, negate, isZero } from './decimal.js';
import { parseAmount, type AmountContext } from './amounts.js';

export type JournalRule =
  | {
      kind: 'automatic-rule';
      source: Location;
      selector: { kind: 'account' | 'payee'; pattern: string };
      tags: Tag[];
    }
  | {
      kind: 'periodic-rule';
      source: Location;
      frequency: 'monthly';
      from: string;
      to: string;
      postings: Posting[];
    };

export interface RuleBlock {
  kind: JournalRule['kind'];
  source: Location;
  header: string;
  lines: { text: string; source: Location }[];
}

const accountPattern =
  /^[\p{L}_][\p{L}\p{N}_-]*(?::[\p{L}_][\p{L}\p{N}_-]*)*$/u;

/** Retain a narrow subset as metadata only. Never evaluate expressions,
 * schedule transactions or apply a tag to recorded activity. */
export function parseRule(
  block: RuleBlock,
  context: AmountContext,
): JournalRule | null {
  const { kind, header, lines, source } = block;
  if (kind === 'automatic-rule') {
    const account = /^=\s+(\S+)$/.exec(header)?.[1];
    const payee = /^=\s+expr\s+payee=~\/([\p{L}\p{N}_ -]+)\/$/u.exec(
      header,
    )?.[1];
    const selector =
      account && accountPattern.test(account)
        ? { kind: 'account' as const, pattern: account }
        : payee?.trim()
          ? { kind: 'payee' as const, pattern: payee }
          : null;
    if (!selector) return null;
    const rule: JournalRule = { kind, source, selector, tags: [] };
    for (const line of lines) {
      if (!line.text.startsWith(';')) return null;
      attachTags(rule, line.text.slice(1), line.source);
    }
    return rule.tags.length ? rule : null;
  }
  const period = /^~\s+monthly\s+from\s+(\S+)\s+to\s+(\S+)$/i.exec(header);
  if (!period) return null;
  const from = parseFullDate(period[1]!);
  const to = parseFullDate(period[2]!);
  if (!from || !to || from >= to || lines.length < 2) return null;

  // Single-commodity templates may omit exactly one amount.
  const postings: Posting[] = [];
  let commodity: string | undefined;
  let residual = -1;
  let total = '0';
  for (const line of lines) {
    const match = /^(\S+)(?:(?: {2}|\t)\s*(.+))?$/.exec(line.text);
    if (!match || !accountPattern.test(match[1]!)) return null;
    if (!match[2]) {
      if (residual !== -1) return null;
      residual = postings.length;
      continue;
    }
    const amount = parseAmount(match[2], context);
    if (!amount || (commodity !== undefined && commodity !== amount.commodity))
      return null;
    commodity = amount.commodity;
    total = add(total, amount.quantity);
    postings.push({
      account: match[1]!,
      amount,
      source: line.source,
      status: '',
      inferred: false,
    });
  }
  if (commodity === undefined) return null;
  if (residual !== -1) {
    const line = lines[residual]!;
    postings.splice(residual, 0, {
      account: line.text,
      amount: { commodity, quantity: negate(total) },
      source: line.source,
      status: '',
      inferred: true,
    });
  } else if (!isZero(total)) return null;
  return { kind, source, frequency: 'monthly', from, to, postings };
}
