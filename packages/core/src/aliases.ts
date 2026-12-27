import type { Location } from './index.js';

export interface AccountAliasInfo {
  originalAccount: string;
  sources: Location[];
}
interface Rule {
  from: string;
  to: string;
  source: Location;
  pattern?: { start: boolean; end: boolean };
}
export const MAX_ACCOUNT_ALIASES = 128;
const MAX_ALIAS_NAME = 4096;
function validSegments(name: string, fragment = false): boolean {
  // A pattern or replacement can match a separator or a prefix like old:.
  // Only a complete rewritten account may be used for the next rule.
  const path = fragment ? 'x' + name + 'x' : name;
  return path.split(':').every((part) => Boolean(part.trim()));
}
function validName(name: string, fragment = false): boolean {
  return (
    Boolean(name) &&
    name.length <= MAX_ALIAS_NAME &&
    !/[[\]()="\\/\p{C}]/u.test(name) &&
    name.split(';').every((part) => !part.trimEnd().includes('  ')) &&
    validSegments(name, fragment)
  );
}

// Fold each capital separately so context-sensitive lowercasing (such as
// final sigma) and expanding mappings cannot shift original string offsets.
function fold(text: string): string {
  return text.replace(/\p{Lu}/gu, (capital) => {
    const lower = capital.toLowerCase();
    return lower.length === capital.length && lower.toUpperCase() === capital
      ? lower
      : capital;
  });
}

export function parseAccountAlias(text: string, source: Location): Rule | null {
  const separator = text.indexOf('=');
  if (!/^alias\s/.test(text) || separator === -1) return null;
  const from = text.slice('alias'.length, separator).trim();
  const to = text.slice(separator + 1).trim();
  // A semicolon is literal in a target, even after two spaces.
  if (!validName(to, from.startsWith('/')) || to.startsWith(';')) return null;
  if (!from.startsWith('/'))
    return validName(from) && !from.includes(';') ? { from, to, source } : null;
  if (from.length > MAX_ALIAS_NAME) return null;
  const pattern = /^\/(\^?)([\p{L}\p{N} _:-]+)(\$?)\/$/u.exec(from);
  if (!pattern) return null;
  const literal = pattern[2]!;
  if (!validName(literal, true) || !literal.trim()) return null;
  // Only reversible one-character case pairs are supported in a pattern.
  for (const char of literal) {
    const upper = char.toUpperCase(),
      lower = char.toLowerCase();
    if (
      lower.length !== char.length ||
      upper.length !== char.length ||
      upper.toLowerCase() !== lower ||
      lower.toUpperCase() !== upper ||
      (char !== upper && char !== lower)
    )
      return null;
  }
  return {
    from: fold(literal),
    to,
    source,
    pattern: { start: Boolean(pattern[1]), end: Boolean(pattern[3]) },
  };
}

function checkLength(length: number) {
  if (length > MAX_ALIAS_NAME)
    throw new RangeError(
      `An aliased account exceeds ${MAX_ALIAS_NAME} characters.`,
    );
}

/** Literal, non-overlapping replacement. No journal text is compiled as a regex. */
function rewrite(
  account: string,
  { from, to, pattern }: Rule,
): string | undefined {
  if (!pattern)
    return account === from || account.startsWith(from + ':')
      ? to + account.slice(from.length)
      : undefined;
  checkLength(account.length);
  const text = fold(account);
  if (pattern.start && pattern.end) return text === from ? to : undefined;
  if (pattern.start)
    return text.startsWith(from) ? to + account.slice(from.length) : undefined;
  if (pattern.end)
    return text.endsWith(from)
      ? account.slice(0, -from.length) + to
      : undefined;
  let cursor = 0,
    result = '';
  for (
    let at = text.indexOf(from);
    at !== -1;
    at = text.indexOf(from, cursor)
  ) {
    checkLength(result.length + at - cursor + to.length);
    result += account.slice(cursor, at) + to;
    cursor = at + from.length;
  }
  return cursor ? result + account.slice(cursor) : undefined;
}

/** Immutable file context; repeated account paths share cached resolution/provenance. */
export class AccountAliases {
  private readonly cache = new Map<
    string,
    { account: string; accountAlias?: AccountAliasInfo }
  >();
  constructor(private readonly rules: readonly Rule[] = []) {}
  with(rule: Rule): AccountAliases {
    if (this.rules.length >= MAX_ACCOUNT_ALIASES)
      throw new RangeError(
        `At most ${MAX_ACCOUNT_ALIASES} active account aliases are supported.`,
      );
    return new AccountAliases([rule, ...this.rules]);
  }
  resolve(originalAccount: string) {
    const cached = this.cache.get(originalAccount);
    if (cached) return cached;
    let account = originalAccount;
    const sources: Location[] = [];
    for (const rule of this.rules) {
      const next = rewrite(account, rule);
      if (next === undefined) continue;
      checkLength(next.length);
      if (!validSegments(next))
        throw new Error('The alias produced an empty account segment.');
      account = next;
      sources.push(rule.source);
    }
    const result = {
      account,
      ...(sources.length ? { accountAlias: { originalAccount, sources } } : {}),
    };
    this.cache.set(originalAccount, result);
    return result;
  }
}
