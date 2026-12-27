import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import cases from '../fixtures/compatibility/cases.json';
import { balances, parseJournal } from './index.js';

describe('compatibility under source encoding changes', () => {
  for (const fixture of cases) {
    it(fixture.id, () => {
      const sources = (fixture.sources ?? [fixture.id + '.journal']).map(
        (name) => ({
          name,
          text: readFileSync(
            new URL('../fixtures/compatibility/' + name, import.meta.url),
            'utf8',
          ),
        }),
      );
      const options = fixture.defaultYear
        ? { defaultYear: fixture.defaultYear }
        : undefined;
      const original = parseJournal(sources, options);
      for (const [bom, newline] of [
        ['\ufeff', '\n'],
        ['', '\r\n'],
        ['\ufeff', '\r\n'],
      ] as const) {
        const encoded = sources.map(({ name, text }) => ({
          name,
          text: bom + text.replace(/^\uFEFF/, '').replace(/\r?\n/g, newline),
        }));
        const result = parseJournal(encoded, options);
        expect(result).toEqual({ ...original, sources: encoded });
        if (fixture.supported)
          expect(balances(result)).toEqual(balances(original));
        else expect(() => balances(result)).toThrow('reports are disabled');
      }
    });
  }
});

describe('financial syntax must not disappear among valid transactions', () => {
  const valid = '2024-01-01 Salary\n  Assets:Cash  100 USD\n  Income:Work\n';
  for (const fragment of [
    'P 2024-01-02 EUR 1.1 USD @ 2 GBP',
    '~ monthly\n  Expenses:Rent  10 USD\n  Assets:Cash',
    '= Expenses\n  Assets:Cash  -1 USD\n  Equity  1 USD',
    '2024-01-02=2024-02-30 Invalid secondary date\n  A  1\n  B',
    ...[
      '1 EUR @@@ 2 USD',
      '1 EUR @@ USD',
      '1 EUR {2 USD}',
      '(2 + 3) USD',
      '== 3 USD + 1',
      '1 USD ==* 2 USD',
    ].map((amount) => '2024-01-02 Gap\n  A  ' + amount + '\n  B'),
    ...['(Memo)', '[Memo]'].map(
      (account) => '2024-01-02 Virtual\n  ' + account + '  2 USD\n  B',
    ),
  ]) {
    it(fragment.replaceAll('\n', ' '), () => {
      const journal = parseJournal([
        { name: 'mixed.journal', text: valid + fragment + '\n' + valid },
      ]);
      expect(
        journal.diagnostics.some(
          (d) =>
            d.file === 'mixed.journal' &&
            d.line >= 4 &&
            d.line <= 3 + fragment.split('\n').length,
        ),
      ).toBe(true);
      expect(() => balances(journal)).toThrow('reports are disabled');
    });
  }
});
