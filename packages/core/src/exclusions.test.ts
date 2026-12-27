import { expect, it } from 'vitest';
import {
  assertValid,
  parseJournal,
  parseJournalSyntax,
  printJournalSyntax,
} from './index.js';

// These are jledger scope decisions. Acceptance by another reader is
// independent of whether jledger can safely calculate a complete report.
const examples = [
  ['empty transaction', '2025-01-01 Empty'],
  ['commodity conversion directive', 'C 1 EUR = 1.2 USD'],
  ['quote exclusion directive', 'N USD'],
  ['external price database', 'price-db quotes.db'],
  ['link directive', 'link receipt'],
  [
    'dated price',
    '2025-01-01 Trade\n  shares  1 ABC @ 2 USD [2024-01-01]\n  cash',
  ],
  ['cost lot', '2026-01-03 Trade\n  shares  2 ABC {10 USD}\n  cash'],
  ['dated lot', '2026-01-03 Trade\n  shares  2 ABC [2025-01-01]\n  cash'],
  ['lot label', '2026-01-03 Trade\n  shares  2 ABC (batch)\n  cash'],
  [
    'basis and sale cost',
    '2026-01-03 Sale\n  shares  -2 ABC {10 USD} @ 11 USD\n  cash',
  ],
  ['total lot cost', '2026-01-03 Trade\n  shares  2 ABC {{20 USD}}\n  cash'],
  ['expression', '2026-01-03 Calculation\n  food  (2 * 3) USD\n  cash'],
  ['definition', 'define hourly = 10 USD'],
  ['predicate', 'assert amount > 0'],
  ['check', 'check amount > 0'],
  ['bucket', 'bucket equity:opening'],
  ['unsupported scope', 'apply fixed USD 1 EUR\nend apply fixed'],
  ['tag scope', 'apply tag project:household\nend apply tag'],
  ['account rule', 'account assets\n  assert commodity == "USD"'],
  ['timeclock', 'i 2026/01/01 09:00:00 work\no 2026/01/01 17:00:00'],
  ['timedot', '2026/01/01\nwork  ....'],
  ['CSV rules', 'fields date,description,amount'],
  ['reader prefix', 'include csv:bank.csv'],
  ['shell expansion', 'include $(date).journal'],
  ['remote source', 'include https://example.invalid/prices'],
  ['percent comment', '% Ledger only'],
  ['pipe comment', '| Ledger only'],
  ['unmatched end marker', 'end comment'],
  ['ambiguous block marker', 'comment ; label'],
  ['script', 'python\n  pass'],
  ['recursive include', 'include **/month.journal'],
  ['extended year', 'Y10000\n1/1 Entry\n  A  1\n  B'],
  ['alternative calendar', '2026-W01-2 Entry\n  A  1\n  B'],
] as const;
it.each(examples)(
  'preserves source and rejects %s before reporting',
  (_name, fragment) => {
    const ordinary = '2026-01-01 Lunch\n  food  4 USD\n  cash\n';
    const source = {
      name: 'boundary.journal',
      text: ordinary + fragment + '\n' + ordinary,
    };
    expect(printJournalSyntax(parseJournalSyntax(source))).toBe(source.text);
    const journal = parseJournal([source]);
    expect(
      journal.diagnostics.some(
        (d) =>
          d.file === source.name &&
          d.line >= 4 &&
          d.line < 4 + fragment.split('\n').length,
      ),
    ).toBe(true);
    expect(() => assertValid(journal)).toThrow('reports are disabled');
  },
);
