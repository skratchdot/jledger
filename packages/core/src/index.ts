export { investmentSnapshot } from './investments.js';
export { annualSpending } from './annual.js';
import { parseMarketPrice, type MarketPrice } from './prices.js';
export { createPriceLookup, type MarketPrice } from './prices.js';
import { attachTags, type Tag } from './tags.js';
export { createPostingTagResolver, type Tag } from './tags.js';
import {
  inferAmounts,
  resolveAssignments,
  type AssignmentTransaction,
} from './assignments.js';
import {
  AccountAliases,
  parseAccountAlias,
  type AccountAliasInfo,
} from './aliases.js';
export { MAX_ACCOUNT_ALIASES } from './aliases.js';
export type { AccountAliasInfo } from './aliases.js';
import {
  hasAccountTypeTag,
  parseAccountType,
  type AccountDeclaration,
} from './account-types.js';
export {
  createAccountTypeResolver,
  matchesAccountType,
  ACCOUNT_TYPE_LABELS,
} from './account-types.js';
export type {
  AccountType,
  AccountDeclaration,
  AccountClassification,
} from './account-types.js';
import { add, isZero, negate, withinHalfUnit } from './decimal.js';
import { parseRule, type RuleBlock, type JournalRule } from './rules.js';
export type { JournalRule } from './rules.js';
import { scanJournalLines } from './syntax.js';
import { resolveIncludes } from './includes.js';
import { checkBalanceAssertions } from './assertions.js';
import { rollupAccountBalances, type AccountHierarchy } from './accounts.js';
export { MAX_ACCOUNT_DEPTH, MAX_ACCOUNT_NODES } from './accounts.js';
export type { AccountHierarchy, AccountRollup } from './accounts.js';
import {
  parseAmount,
  parsePostingAmount,
  operatorIndex,
  balancingAmount,
  inferExchange,
  parseCommodityFormat,
  formatCommodityName,
  type CommodityFormat,
  type DecimalMark,
} from './amounts.js';
export { parseAmount } from './amounts.js';
export type { AmountContext, CommodityFormat, DecimalMark } from './amounts.js';
import {
  hasPostingDateSyntax,
  transactionHeader,
  parseTransactionDate,
  parsePostingDateComment,
} from './dates.js';
export { effectivePostingDate } from './dates.js';
export { effectivePostingStatus } from './statuses.js';
export {
  resolveIncludes,
  MAX_INCLUDE_DEPTH,
  MAX_JOURNAL_SOURCES,
} from './includes.js';
export type { IncludeEdge, IncludeGraph } from './includes.js';
export {
  scanJournalLines,
  parseJournalSyntax,
  printJournalSyntax,
} from './syntax.js';
export type { SyntaxKind, SyntaxLine, JournalSyntax } from './syntax.js';
export { add, negate, isZero, compare } from './decimal.js';

export interface Source {
  name: string;
  text: string;
}
export interface Location {
  file: string;
  line: number;
}
export interface Diagnostic extends Location {
  code: string;
  message: string;
}
export interface Amount {
  quantity: string;
  commodity: string;
  /** Present only when a bare quantity inherited its commodity from a D directive. */
  commoditySource?: Location;
}
export type Status = '' | '*' | '!';
export interface Posting {
  tags?: Tag[];
  /** Parentheses exempt this posting from balancing. Brackets balance separately. */
  virtual?: 'unbalanced' | 'balanced';
  account: string;
  /** Present when source-ordered literal aliases matched this posting. */
  accountAlias?: AccountAliasInfo;
  /** Explicit primary posting date; absent means the transaction date. */
  date?: string;
  /** Source of a date on a separate continuation line; the posting source is unchanged. */
  dateSource?: Location;
  /** Explicit secondary date, independent of the primary reporting date. */
  date2?: string;
  date2Source?: Location;
  /** Original units used for reports and balance assertions. */
  amount: Amount;
  /** Used only for balancing. Inferred costs have no written price. */
  cost?: { kind: 'unit' | 'total'; amount: Amount; inferred?: true };
  inferred: boolean;
  /** Part of a split assignment. Only its final amount carries the assertion. */
  assignmentPart?: boolean;
  /** The asserted commodity balance; consult scope flags and diagnostics for validity. */
  balanceAssertion?: Amount;
  /** A == or ==* assertion requires zero balances in every other checked commodity. */
  balanceAssertionTotal?: boolean;
  /** A =* or ==* assertion includes this account and its descendants. */
  balanceAssertionInclusive?: boolean;
  status: Status;
  source: Location;
}
export interface Transaction {
  roundedCost?: true;
  tags?: Tag[];
  date: string;
  /** Optional secondary date following = in the header. */
  date2?: string;
  /** Present only when a yearless header used an explicit year directive. */
  inferredYear?: { year: string; source: Location };
  /** Present only when a yearless header used the caller's defaultYear. */
  fallbackYear?: string;
  status: Status;
  code: string;
  description: string;
  postings: Posting[];
  source: Location;
}
/** hledger uses the full description for either field without a separator. */
export function splitDescription(description: string) {
  const separator = description.indexOf('|');
  return separator === -1
    ? { payee: description, note: description }
    : {
        payee: description.slice(0, separator).trimEnd(),
        note: description.slice(separator + 1).trimStart(),
      };
}

export interface MetadataDeclaration {
  kind: 'payee' | 'tag';
  name: string;
  source: Location;
}

export interface Journal {
  /** Transactions balanced at the written precision of a unit cost counterpart. */
  roundedCostCount?: number;
  /** Source metadata only. Rules never modify recorded transactions. */
  rules?: JournalRule[];
  prices: MarketPrice[];
  hasWildcardIncludes?: true;
  metadataDeclarations: MetadataDeclaration[];
  transactions: Transaction[];
  diagnostics: Diagnostic[];
  sources: Source[];
  accountDeclarations: AccountDeclaration[];
}
export interface Balance {
  account: string;
  amounts: Amount[];
}

type PendingPosting = Omit<Posting, 'amount'> & { amount: Amount | null };
type PendingTransaction = Omit<Transaction, 'postings'> & {
  postings: PendingPosting[];
};

export interface ParseJournalOptions {
  /** Four-digit year for month/day headers without a scoped Y or year directive. */
  defaultYear?: string;
  /** Require an exact account declaration for every canonical posting name. */
  strictAccounts?: boolean;
  strictPayees?: boolean;
  strictTags?: boolean;
}

// A virtual wrapper belongs to the whole posting and is stripped first.
// Parentheses within a path component can be part of its literal name.
function invalidAccountDelimiters(name: string): boolean {
  if (name.startsWith('(') || /[[\]=]/.test(name)) return true;
  let depth = 0;
  for (const char of name) {
    if (char === '(') depth++;
    if (char === ')') {
      if (!depth) return true;
      depth--;
    }
    if (char === ':' && depth) return true;
  }
  return depth !== 0;
}

// hledger and Ledger test the cost residual at the cash posting's precision.
// Never change the written price, the quantity, or the cash balance.
function matchesSettlementPrecision(
  group: PendingPosting[],
  totals: Map<string, string>,
) {
  if (group.length !== 2 || totals.size !== 1) return false;
  const priced = group.find((p) => p.cost?.kind === 'unit');
  const cash = group.find((p) => !p.cost)?.amount;
  if (
    !priced?.amount ||
    !cash ||
    priced.amount.commodity === cash.commodity ||
    isZero(cash.quantity) ||
    isZero(priced.amount.quantity) ||
    priced.amount.quantity.startsWith('-') === cash.quantity.startsWith('-')
  )
    return false;
  return withinHalfUnit(totals.get(cash.commodity)!, cash.quantity);
}

export function parseJournal(
  sources: Source[],
  {
    defaultYear,
    strictAccounts,
    strictPayees,
    strictTags,
  }: ParseJournalOptions = {},
): Journal {
  const journal: Journal = {
    transactions: [],
    prices: [],
    diagnostics: [],
    sources,
    accountDeclarations: [],
    metadataDeclarations: [],
  };
  const error = (where: Location, code: string, message: string) =>
    journal.diagnostics.push({ ...where, code, message });
  const graph = resolveIncludes(sources);
  journal.diagnostics.push(...graph.diagnostics);
  if (journal.diagnostics.length) return journal;
  if (graph.hasWildcardIncludes) journal.hasWildcardIncludes = true;
  const byName = new Map(sources.map((source) => [source.name, source]));
  const includes = new Map<string, Map<number, string[]>>();
  for (const edge of graph.edges) {
    const lines = includes.get(edge.from) ?? new Map<number, string[]>();
    const names = lines.get(edge.line) ?? [];
    names.push(edge.to);
    lines.set(edge.line, names);
    includes.set(edge.from, lines);
  }
  let hasAssertions = false;
  const assignments: AssignmentTransaction[] = [];
  // Repeated declarations within one include tree share hledger's type
  // precedence. Independent roots have different merging rules.
  const typedDeclarations = new Map<
    string,
    { root: string; first: AccountDeclaration; other?: AccountDeclaration }
  >();
  let root: string;
  const readAccountType = (
    declaration: AccountDeclaration,
    comment: string,
    location: Location,
  ) => {
    const start = declaration.tags?.length ?? 0;
    attachTags(declaration, comment, location);
    if (declaration.type) return;
    // The first exact type key wins. Inspect only this line's new tags.
    const tag = declaration.tags?.slice(start).find((t) => t.name === 'type');
    if (!tag) return;
    const type = parseAccountType(tag.value);
    if (!type) {
      error(
        location,
        'account-type',
        'Unknown account type. Use A, L, E, R, X, C, V, G or asset, liability, equity, revenue, expense, cash, conversion, gains.',
      );
      return;
    }
    const previous = typedDeclarations.get(declaration.account);
    const conflict =
      previous?.first.type === type ? previous.other : previous?.first;
    if (conflict && previous?.root !== root) {
      error(
        location,
        'account-type',
        `Conflicting account types across independent roots for ${declaration.account}; the earlier type is at ${conflict.typeSource!.file}:${conflict.typeSource!.line}.`,
      );
      return;
    }
    declaration.type = type;
    declaration.typeSource = location;
    if (!previous)
      typedDeclarations.set(declaration.account, { root, first: declaration });
    else if (previous.first.type !== type) previous.other ??= declaration;
  };
  interface AccountScope {
    prefix: string;
    parent: AccountScope | undefined;
  }
  interface ParsingContext {
    scope: AccountScope | undefined;
    aliases?: AccountAliases;
    defaultYear?: NonNullable<Transaction['inferredYear']>;
    decimalMark?: DecimalMark;
    defaultCommodity?: string;
    defaultCommoditySource?: Location;
    defaultCommodityFormat?: CommodityFormat;
    commodityFormats: Map<string, CommodityFormat>;
  }
  // Keep the source array intact while solving independent groups. Insert
  // split residuals next to the original posting even when groups interleave.
  function balanceGroup(current: PendingTransaction, group: PendingPosting[]) {
    if (!group.length) return true;
    const missing = group.filter((p) => !p.amount);
    if (missing.length === 1 && group.length === 1) {
      error(
        missing[0]!.source,
        'inference',
        'An omitted amount needs an explicit amount in its balancing group.',
      );
      return false;
    }
    if (missing.length > 1) {
      error(
        current.source,
        'inference',
        'Only one amount may be omitted per balancing group.',
      );
      return false;
    }
    const totals = new Map<string, string>();
    for (const posting of group) {
      if (!posting.amount) continue;
      const amount = balancingAmount(posting.amount, posting.cost);
      totals.set(
        amount.commodity,
        add(totals.get(amount.commodity) ?? '0', amount.quantity),
      );
    }
    if (missing.length) {
      const omitted = missing[0]!;
      if (totals.size === 1) {
        const [commodity, quantity] = [...totals][0]!;
        omitted.amount = { commodity, quantity: negate(quantity) };
      } else {
        // Each residual has an explicit input, so expansion is at most linear.
        const amounts = inferAmounts(totals);
        if (amounts.length > 4096) {
          error(
            omitted.source,
            'inference',
            'An omitted posting may infer at most 4096 amounts.',
          );
          return false;
        }
        current.postings.splice(
          current.postings.indexOf(omitted),
          1,
          ...amounts.map((amount) => ({ ...omitted, amount })),
        );
      }
    } else if (
      [...totals.values()].some((total) => !isZero(total)) &&
      !inferExchange(group, totals)
    ) {
      if (matchesSettlementPrecision(group, totals)) {
        current.roundedCost = true;
        return true;
      }
      error(
        current.source,
        'unbalanced',
        'Balance real and bracketed postings separately. Check the cost and settlement precision. Write an explicit unit or total cost when the inferred price would require rounding.',
      );
      return false;
    }
    return true;
  }
  function parseSource(source: Source, inherited: ParsingContext) {
    // Years, decimal marks and alias scopes are file-local/inherited; commodity formats flow through includes.
    const context = { ...inherited };
    let commodityBlock:
      | { commodity: string; previous: CommodityFormat | undefined }
      | undefined;
    let accountBlock: AccountDeclaration | undefined;
    let tx: PendingTransaction | null = null;
    let txErrors = 0;
    let continuationPosting: PendingPosting | undefined;
    let blockComment = false;
    let ruleBlock: RuleBlock | undefined;
    const finishRule = () => {
      if (!ruleBlock) return;
      const rule =
        context.scope || context.aliases ? null : parseRule(ruleBlock, context);
      if (rule) (journal.rules ??= []).push(rule);
      else
        error(
          ruleBlock.source,
          ruleBlock.kind,
          ruleBlock.kind === 'automatic-rule'
            ? 'Automatic posting rules can change recorded amounts. Only tag comments on simple account or payee selectors are supported as metadata.'
            : 'Periodic templates require a dated monthly range and balanced single-commodity postings. Only plain, unaliased accounts are supported.',
        );
      ruleBlock = undefined;
    };
    const finish = () => {
      continuationPosting = undefined;
      if (!tx) return;
      const current = tx;
      tx = null;
      if (journal.diagnostics.length > txErrors) return;
      const hasVirtual = current.postings.some((p) => p.virtual);
      const only =
        current.postings.length === 1 ? current.postings[0] : undefined;
      const standaloneZero =
        only?.amount && isZero(only.amount.quantity) && !only.cost;
      if (current.postings.length < 2 && !hasVirtual && !standaloneZero) {
        error(
          current.source,
          'postings',
          'Provide two postings or a single explicit zero without a cost.',
        );
        return;
      }
      if (current.postings.some((p) => !p.amount && p.balanceAssertion)) {
        // Reserve the source-order slot until chronological replay resolves
        // the assignment or removes the invalid transaction.
        assignments.push(current);
        journal.transactions.push(current as Transaction);
        return;
      }
      if (hasVirtual) {
        const real: PendingPosting[] = [];
        const balanced: PendingPosting[] = [];
        for (const posting of current.postings) {
          if (posting.virtual === 'unbalanced') {
            posting.amount ??= { commodity: '', quantity: '0' };
          } else if (posting.virtual === 'balanced') balanced.push(posting);
          else real.push(posting);
        }
        if (!balanceGroup(current, real) || !balanceGroup(current, balanced))
          return;
      } else if (!balanceGroup(current, current.postings)) return;
      if (current.roundedCost)
        journal.roundedCostCount = (journal.roundedCostCount ?? 0) + 1;
      journal.transactions.push({
        ...current,
        postings: current.postings as Posting[],
      });
    };
    let lastLine = 1;
    for (const node of scanJournalLines(source)) {
      lastLine = node.line;
      const raw = source.text.slice(node.bodyStart, node.bodyEnd);
      const location = { file: source.name, line: node.line };
      if (ruleBlock) {
        if (/^\s/.test(raw)) {
          const text = raw.trim();
          if (text) ruleBlock.lines.push({ text, source: location });
          continue;
        }
        finishRule();
      }
      const postingComment = node.kind === 'comment' && /^\s+;/.test(raw);
      // Only an uninterrupted chain of indented semicolon comments belongs to a posting.
      if (!postingComment) continuationPosting = undefined;
      if (node.kind === 'block-comment-body') continue;
      if (node.kind === 'block-comment-end') {
        blockComment = false;
        continue;
      }
      if (node.kind === 'block-comment-start') {
        accountBlock = undefined;
        commodityBlock = undefined;
        finish();
        blockComment = true;
        continue;
      }
      let postingDate: string | undefined;
      let postingDate2: string | undefined;
      const semicolon = raw.indexOf(';');
      if (tx && /^\s/.test(raw) && semicolon >= 0) {
        const comment = raw.slice(semicolon + 1);
        if (postingComment) {
          if (!tx.postings.length) attachTags(tx, comment, location);
          else if (continuationPosting)
            attachTags(continuationPosting, comment, location);
        }
        if (hasPostingDateSyntax(comment)) {
          // Before the first posting, an indented comment belongs to the header.
          if (postingComment && !tx.postings.length) continue;
          if (
            node.kind === 'comment' &&
            (!postingComment || !continuationPosting)
          ) {
            error(
              location,
              'posting-date',
              'A continuation posting date requires an indented semicolon comment directly after a posting or its continuation comments.',
            );
            continue;
          }
          const parsed = parsePostingDateComment(comment, tx.date);
          if (parsed.error) {
            error(location, 'posting-date', parsed.error);
            continue;
          }
          if (continuationPosting) {
            if (parsed.date && !continuationPosting.date) {
              continuationPosting.date = parsed.date;
              continuationPosting.dateSource = location;
            }
            if (parsed.date2 && !continuationPosting.date2) {
              continuationPosting.date2 = parsed.date2;
              continuationPosting.date2Source = location;
            }
            continue;
          }
          postingDate2 = parsed.date2;
          postingDate = parsed.date;
        }
      }
      if (node.kind === 'blank') {
        accountBlock = undefined;
        commodityBlock = undefined;
        finish();
        continue;
      }
      if (node.kind === 'comment') {
        if (raw.startsWith('*')) {
          commodityBlock = undefined;
          finish();
        }
        if (accountBlock && !accountBlock.notes && /^\s/.test(raw)) {
          if (/^\s+;/.test(raw))
            readAccountType(accountBlock, raw.slice(semicolon + 1), location);
          else {
            if (hasAccountTypeTag(raw))
              error(
                location,
                'account-type',
                'Account type continuation tags require an indented semicolon comment.',
              );
            accountBlock = undefined;
          }
        } else accountBlock = undefined;
        continue;
      }
      const content = raw.split(';')[0]!.trimEnd();
      if (!/^\s/.test(raw)) {
        accountBlock = undefined;
        commodityBlock = undefined;
        finish();
        if (node.kind === 'automatic-rule' || node.kind === 'periodic-rule') {
          ruleBlock = {
            kind: node.kind,
            header: raw.trimEnd(),
            source: location,
            lines: [],
          };
          continue;
        }
        if (/^apply account(?:\s|$)/.test(raw)) {
          const name = raw.slice('apply account'.length).trim();
          const prefix = (context.scope?.prefix ?? '') + name + ':';
          if (
            !name ||
            /[;\t]| {2}/.test(name) ||
            invalidAccountDelimiters(name) ||
            name.split(':').some((part) => !part || part.trim() !== part) ||
            prefix.length > 1024
          ) {
            error(
              location,
              'account-scope',
              'Use a plain account prefix without comments. Combined prefixes may contain at most 1024 characters including separators.',
            );
          } else {
            context.scope = { prefix, parent: context.scope };
          }
          continue;
        }
        if (/^end apply account(?:\s|$)/.test(raw)) {
          if (!context.scope || raw.trimEnd() !== 'end apply account')
            error(
              location,
              'account-scope',
              'Use end apply account on its own line inside an account scope.',
            );
          else context.scope = context.scope.parent;
          continue;
        }
        const children = includes.get(source.name)?.get(node.line);
        if (children) {
          for (const child of children)
            parseSource(byName.get(child)!, context);
          continue;
        }
        if (/^(payee|tag)(?:\s|$)/.test(raw)) {
          const kind = raw.startsWith('tag') ? 'tag' : 'payee';
          // Payee names stop at the first semicolon. A tag is one token,
          // including any attached semicolon. Comments follow whitespace.
          const name =
            kind === 'payee'
              ? content.slice(kind.length).trim()
              : /^tag\s+(\S+)(?:\s+;.*)?\s*$/.exec(raw)?.[1];
          if (!name) {
            error(
              location,
              'metadata-declaration',
              kind === 'payee'
                ? 'A payee declaration requires a name.'
                : 'A tag declaration requires one name without spaces.',
            );
          } else
            journal.metadataDeclarations.push({ kind, name, source: location });
          continue;
        }
        if (/^alias(?:\s|$)/.test(content)) {
          const rule = parseAccountAlias(raw, location);
          if (!rule)
            error(
              location,
              'account-alias',
              'Use alias OLD = NEW or alias /text/ = NEW with optional ^ and $ anchors. Use nonempty account segments. Escapes and general regular expressions are unsupported.',
            );
          else {
            try {
              context.aliases = (context.aliases ?? new AccountAliases()).with(
                rule,
              );
            } catch (cause) {
              error(location, 'account-alias-limit', (cause as Error).message);
            }
          }
          continue;
        }
        if (/^end aliases(?:\s|$)/.test(content)) {
          if (raw.trimEnd() !== 'end aliases')
            error(
              location,
              'account-alias',
              'Use end aliases without other text.',
            );
          else delete context.aliases;
          continue;
        }
        if (/^(?:Y(?=\s|\d|$)|year(?:\s|$))/.test(content)) {
          const declaration = content.match(/^(?:Y\s*|year\s+)(\d{4})$/);
          if (!declaration)
            error(
              location,
              'default-year',
              'Use Y2024, Y 2024, or year 2024 with a four-digit year from 0000 through 9999.',
            );
          else
            context.defaultYear = { year: declaration[1]!, source: location };
          continue;
        }
        if (/^decimal-mark(?:\s|$)/.test(content)) {
          const match = content.match(/^decimal-mark\s+([.,])$/);
          if (!match)
            error(
              location,
              'decimal-mark',
              'Use decimal-mark . or decimal-mark , without other options.',
            );
          else context.decimalMark = match[1] as DecimalMark;
          continue;
        }
        if (/^D(?:\s|$)/.test(content)) {
          const declaration = parseCommodityFormat(
            content.slice(1).trim(),
            context,
          );
          if (!declaration?.format) {
            error(
              location,
              'default-commodity',
              'Use D with an unsigned decimal example such as D 1.00 USD. A single separator must be decimal in the current format.',
            );
          } else if (!declaration.inherited) {
            context.defaultCommodity = declaration.commodity;
            context.defaultCommoditySource = location;
            context.defaultCommodityFormat = declaration.format;
          }
          continue;
        }
        if (/^commodity(?:\s|$)/.test(content)) {
          const declaration = parseCommodityFormat(
            content.slice('commodity'.length).trim(),
            context,
          );
          if (!declaration)
            error(
              location,
              'commodity-format',
              'Use a supported commodity name or numeric format example. Include a decimal separator in numeric examples.',
            );
          else {
            if (declaration.format)
              context.commodityFormats.set(
                declaration.commodity,
                declaration.format,
              );
            else {
              const commodity = declaration.commodity;
              // The bare declaration resets the style for future postings.
              // Its own format lines still read the style before the block.
              commodityBlock = {
                commodity,
                previous: context.commodityFormats.get(commodity),
              };
              context.commodityFormats.delete(commodity);
            }
          }
          continue;
        }
        if (/^account\s+\S/.test(content)) {
          // A semicolon preceded by a single space or tab belongs to the name.
          const body = raw.slice('account'.length).trim();
          const delimiter = /[ \t]{2,}/.exec(body);
          let account = body.slice(0, delimiter?.index).replaceAll('\t', ' ');
          if (
            (delimiter &&
              body[delimiter.index + delimiter[0].length] !== ';') ||
            invalidAccountDelimiters(account) ||
            account.split(':').some((part) => !part.trim())
          ) {
            error(
              location,
              'account',
              'Invalid or unsupported declared account name.',
            );
            continue;
          }
          if (context.scope) account = context.scope.prefix + account;
          if (context.aliases) {
            try {
              account = context.aliases.resolve(account).account;
            } catch (cause) {
              error(
                location,
                cause instanceof RangeError
                  ? 'account-alias-limit'
                  : 'account-alias',
                (cause as Error).message,
              );
              continue;
            }
          }
          accountBlock = { account, source: location };
          journal.accountDeclarations.push(accountBlock);
          if (delimiter)
            readAccountType(
              accountBlock,
              body.slice(delimiter.index + delimiter[0].length),
              location,
            );
          continue;
        }
        if (/^P(?:\s|$)/.test(content)) {
          const price = parseMarketPrice(
            content,
            location,
            context,
            context.defaultYear?.year,
            defaultYear,
          );
          if (!price)
            error(
              location,
              'market-price',
              'Use P DATE [HH:MM[:SS]] COMMODITY AMOUNT with a valid date and an exact price.',
            );
          else journal.prices.push(price);
          continue;
        }
        const header = content.match(transactionHeader);
        if (!header) {
          error(
            location,
            'unsupported',
            'Unsupported directive or journal syntax. See docs/compatibility.md. Includes must not be ignored.',
          );
          continue;
        }
        const partial = !/^\d{4}[-/.]/.test(header[1]!);
        const year = context.defaultYear?.year ?? defaultYear;
        if (partial && (typeof year !== 'string' || !/^\d{4}$/.test(year))) {
          error(
            location,
            'default-year-required',
            'Yearless transaction dates require a four-digit defaultYear or an earlier Y2024 or year 2024 directive. Full dates do not set a default year.',
          );
          continue;
        }
        const date = parseTransactionDate(header[1]!, year);
        if (!date) {
          error(location, 'date', 'Invalid calendar date.');
          continue;
        }
        const date2 = header[2]
          ? parseTransactionDate(header[2], date.slice(0, 4))
          : undefined;
        if (date2 === null) {
          error(location, 'date', 'Invalid secondary calendar date.');
          continue;
        }
        let rest = header[3] ?? '';
        let status: Status = '';
        if (/^[*!](?:\s|$)/.test(rest)) {
          status = rest[0] as Status;
          rest = rest.slice(1).trimStart();
        }
        let code = '';
        if (rest.startsWith('(')) {
          const match = rest.match(/^\(([^)]*)\)(?:\s+|$)/);
          if (!match) {
            error(location, 'code', 'Invalid transaction code.');
            continue;
          }
          code = match[1]!;
          rest = rest.slice(match[0].length);
        }
        txErrors = journal.diagnostics.length;
        tx = {
          date,
          ...(date2 ? { date2 } : {}),
          ...(partial && context.defaultYear
            ? { inferredYear: context.defaultYear }
            : {}),
          ...(partial && !context.defaultYear ? { fallbackYear: year! } : {}),
          status,
          code,
          description: rest,
          source: location,
          postings: [],
        };
        if (semicolon >= 0) attachTags(tx, raw.slice(semicolon + 1), location);
      } else {
        if (
          !tx &&
          commodityBlock !== undefined &&
          /^format(?:\s|$)/.test(content.trim())
        ) {
          const { commodity, previous } = commodityBlock;
          const declaration = parseCommodityFormat(
            content.trim().slice('format'.length).trim(),
            {
              ...context,
              commodityFormats: new Map(
                previous ? [[commodity, previous]] : [],
              ),
            },
          );
          if (!declaration?.format || declaration.commodity !== commodity)
            error(
              location,
              'commodity-format',
              'A format subdirective must contain a supported numeric example of the declared commodity.',
            );
          else context.commodityFormats.set(commodity, declaration.format);
          continue;
        }
        if (accountBlock && !tx) {
          // Note text is literal, including semicolons. The first note
          // ends the declaration's contiguous type/tag comments.
          const note = /^note[ \t]+(.+)$/u.exec(raw.trim());
          if (note) {
            (accountBlock.notes ??= []).push({
              text: note[1]!,
              source: location,
            });
          } else {
            error(
              location,
              'account-subdirective',
              'Only note TEXT is supported here. Account aliases, rules and checks can change posting results.',
            );
          }
          continue;
        }
        if (!tx) {
          error(
            location,
            'posting',
            'Posting or directive metadata outside a transaction is not supported.',
          );
          continue;
        }
        let body = content.trim();
        let status: Status = '';
        if (/^[*!]\s/.test(body)) {
          status = body[0] as Status;
          body = body.slice(1).trimStart();
        }
        // Split only the first separator; spacing inside quoted commodities is literal.
        const separator = /\t+| {2,}/.exec(body);
        let account = separator ? body.slice(0, separator.index) : body;
        let virtual: Posting['virtual'];
        if (account.startsWith('(') && account.endsWith(')'))
          virtual = 'unbalanced';
        if (account.startsWith('[') && account.endsWith(']'))
          virtual = 'balanced';
        if (virtual) account = account.slice(1, -1);
        if (
          !account ||
          account.trim() !== account ||
          invalidAccountDelimiters(account) ||
          account.split(':').some((p) => !p.trim())
        ) {
          error(
            location,
            'account',
            'Invalid account name or mismatched virtual posting delimiters.',
          );
          continue;
        }
        if (context.scope) account = context.scope.prefix + account;
        let accountAlias: AccountAliasInfo | undefined;
        if (context.aliases) {
          try {
            const resolved = context.aliases.resolve(account);
            account = resolved.account;
            accountAlias = resolved.accountAlias;
          } catch (cause) {
            error(
              location,
              cause instanceof RangeError
                ? 'account-alias-limit'
                : 'account-alias',
              (cause as Error).message,
            );
            continue;
          }
        }
        const amountText = separator
          ? body.slice(separator.index + separator[0].length).trim()
          : '';
        let postingAmountText = amountText;
        let balanceAssertion: Amount | null = null;
        let balanceAssertionTotal = false;
        let balanceAssertionInclusive = false;
        const assertionIndex = operatorIndex(amountText, '=');
        if (assertionIndex >= 0) {
          const operator = amountText.slice(assertionIndex).match(/^=+/)![0];
          const target = amountText.slice(assertionIndex + operator.length);
          balanceAssertionInclusive = target.startsWith('*');
          if (
            operator.length > 2 ||
            (target.trimStart().startsWith('*') && !balanceAssertionInclusive)
          ) {
            error(
              location,
              'balance-assertion-syntax',
              'Use =, ==, =* or ==* balance assertions without spaces inside the operator. Extra operators are not supported.',
            );
            continue;
          }
          balanceAssertionTotal = operator === '==';
          postingAmountText = amountText.slice(0, assertionIndex).trimEnd();
          balanceAssertion = parseAmount(
            (balanceAssertionInclusive ? target.slice(1) : target).trim(),
            context,
          );
          if (!balanceAssertion) {
            error(
              location,
              'balance-assertion-syntax',
              'Use a supported explicit quantity and commodity after =, ==, =* or ==*. Costs, expressions and extra assertion operators are not supported.',
            );
            continue;
          }
        }
        const parsed = postingAmountText
          ? parsePostingAmount(postingAmountText, context)
          : null;
        if (postingAmountText && !parsed) {
          error(
            location,
            'amount',
            'Unsupported amount or grouping. Use an exact amount and optionally @ unit cost or @@ total cost.',
          );
          continue;
        }
        if (balanceAssertion) hasAssertions = true;
        const posting: PendingPosting = {
          ...(virtual ? { virtual } : {}),
          ...(balanceAssertion ? { balanceAssertion } : {}),
          ...(balanceAssertionTotal ? { balanceAssertionTotal: true } : {}),
          ...(balanceAssertionInclusive
            ? { balanceAssertionInclusive: true }
            : {}),
          ...(postingDate ? { date: postingDate } : {}),
          ...(postingDate2 ? { date2: postingDate2 } : {}),
          account,
          ...(accountAlias ? { accountAlias } : {}),
          amount: parsed?.amount ?? null,
          ...(parsed?.cost ? { cost: parsed.cost } : {}),
          status,
          inferred: !parsed,
          source: location,
        };
        if (semicolon >= 0)
          attachTags(posting, raw.slice(semicolon + 1), location);
        tx.postings.push(posting);
        continuationPosting = posting;
      }
    }
    finishRule();
    finish();
    if (blockComment)
      error(
        { file: source.name, line: lastLine },
        'comment',
        'Unterminated comment block.',
      );
  }
  for (root of graph.entryPoints)
    parseSource(byName.get(root)!, {
      scope: undefined,
      commodityFormats: new Map(),
    });
  if (assignments.length)
    journal.diagnostics.push(
      ...resolveAssignments(journal.transactions, assignments),
    );
  if (hasAssertions && !journal.diagnostics.length)
    journal.diagnostics.push(...checkBalanceAssertions(journal.transactions));
  if (
    (strictAccounts || strictPayees || strictTags) &&
    !journal.diagnostics.length
  ) {
    // Declarations may follow the first use. Report each missing name once
    // even when a posting expands into several commodities.
    const accounts = strictAccounts
      ? new Set(journal.accountDeclarations.map((d) => d.account))
      : undefined;
    const payees = strictPayees ? new Set<string>() : undefined;
    const tags = strictTags
      ? new Set(['date', 'date2', 'type', 'assert'])
      : undefined;
    for (const declaration of journal.metadataDeclarations)
      (declaration.kind === 'payee' ? payees : tags)?.add(declaration.name);
    function check(
      seen: Set<string>,
      kind: string,
      name: string,
      source: Location,
    ) {
      if (seen.has(name)) return;
      seen.add(name);
      error(
        source,
        'undeclared-' + kind,
        `Missing ${kind} declaration for ${name || 'an empty name'}.`,
      );
    }
    function checkTags(owner: { tags?: Tag[] }) {
      if (tags && owner.tags)
        for (const tag of owner.tags) check(tags, 'tag', tag.name, tag.source);
    }
    if (tags)
      for (const declaration of journal.accountDeclarations)
        checkTags(declaration);
    for (const transaction of journal.transactions) {
      if (payees)
        check(
          payees,
          'payee',
          splitDescription(transaction.description).payee,
          transaction.source,
        );
      if (tags) checkTags(transaction);
      if (accounts || tags)
        for (const posting of transaction.postings) {
          if (accounts)
            check(accounts, 'account', posting.account, posting.source);
          if (tags) checkTags(posting);
        }
    }
  }
  return journal;
}

export function assertValid(journal: Journal): void {
  if (journal.diagnostics.length)
    throw new Error(
      'Journal has errors; reports are disabled to avoid incomplete totals.',
    );
}

/** Direct account balances; commodity quantities are never added to other commodities. */
export function balances(journal: Journal): Balance[] {
  assertValid(journal);
  const accounts = new Map<string, Map<string, string>>();
  for (const tx of journal.transactions)
    for (const p of tx.postings) {
      let totals = accounts.get(p.account);
      if (!totals) {
        totals = new Map();
        accounts.set(p.account, totals);
      }
      totals.set(
        p.amount.commodity,
        add(totals.get(p.amount.commodity) ?? '0', p.amount.quantity),
      );
    }
  return [...accounts]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([account, totals]) => ({
      account,
      amounts: [...totals]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([commodity, quantity]) => ({ commodity, quantity })),
    }));
}
/** Full-journal direct balances plus inclusive parent/descendant totals, by commodity. */
export function accountHierarchy(journal: Journal): AccountHierarchy {
  const direct = balances(journal); // Also refuses every journal diagnostic.
  return { direct, inclusive: rollupAccountBalances(direct) };
}

const currencyCodes = new Set(Intl.supportedValuesOf('currency'));
const currencyDigits = new Map<string, number>();
const symbolCurrencies: Record<string, string> = {
  $: 'USD',
  '€': 'EUR',
  '£': 'GBP',
  '¥': 'JPY',
  '₹': 'INR',
  '₩': 'KRW',
  '₽': 'RUB',
  '₺': 'TRY',
  '₫': 'VND',
  '₪': 'ILS',
  '₱': 'PHP',
  '฿': 'THB',
};

/** Stable English display formatting; never rounds or converts quantities to floats. */
export function formatAmount({ quantity, commodity }: Amount): string {
  const symbolCurrency = Object.hasOwn(symbolCurrencies, commodity)
    ? symbolCurrencies[commodity]
    : undefined;
  const currency =
    symbolCurrency ?? (currencyCodes.has(commodity) ? commodity : undefined);
  let minimumDigits = 0;
  if (currency) {
    let digits = currencyDigits.get(currency);
    if (digits === undefined) {
      digits =
        new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency,
        }).resolvedOptions().minimumFractionDigits ?? 2;
      currencyDigits.set(currency, digits);
    }
    minimumDigits = digits;
  }
  const [whole = '0', fraction = ''] = quantity.replace(/^[+-]/, '').split('.');
  const integer = whole.replace(/^0+(?=\d)/, '');
  const decimal = fraction.padEnd(minimumDigits, '0');
  const negative = quantity.startsWith('-') && /[1-9]/.test(integer + fraction);
  const number = `${negative ? '-' : ''}${symbolCurrency ? commodity : ''}${integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${decimal ? `.${decimal}` : ''}`;
  return `${number}${commodity && !symbolCurrency ? ` ${formatCommodityName(commodity)}` : ''}`;
}

export {
  createReportIndex,
  TAG_PAGE_SIZE,
  type Activity,
  type QueryControl,
  type ReportQuery,
  type Report,
  type PeriodComparison,
} from './reports.js';
export {
  amountRangeError,
  InvalidAmountRangeError,
  dateRangeError,
  InvalidDateRangeError,
  monthBounds,
  matchesAccount,
  matchesPosting,
  previousMonthFilters,
  previousPeriodFilters,
  type Filters,
  type PostingFilters,
} from './report-filters.js';
export {
  financialStatements,
  type StatementOptions,
  type Statements,
  type StatementUnit,
  type Position,
  type ValuationLine,
} from './statements.js';

export {
  monthlyBudget,
  UnsupportedBudgetPeriodError,
  type MonthlyBudget,
  type BudgetRow,
} from './budget.js';
