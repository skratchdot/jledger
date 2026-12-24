import { deepStrictEqual } from 'node:assert';
import { readFileSync } from 'node:fs';
import { scanJournalLines as baseline } from '../packages/core/dist/index.js';
import { scanJournalLines as candidate } from './peggy.mjs';

const read = (name) =>
  readFileSync(
    new URL('../packages/core/fixtures/compatibility/' + name, import.meta.url),
    'utf8',
  );
const cases = JSON.parse(read('cases.json'));
const names = new Set(cases.flatMap((c) => c.sources ?? [c.id + '.journal']));
const sources = [...names].map((name) => ({ name, text: read(name) }));
sources.push(
  ...[
    '',
    '\ufeff',
    '\r',
    'comment\n\nend comment \r\n',
    'comment\n🌿',
    '2024/2/3;note\n\tA\t1\n  B',
  ].map((text) => ({ name: 'edge', text })),
);
for (const source of sources) {
  deepStrictEqual(candidate(source), [...baseline(source)], source.name);
}
console.log(
  cases.length,
  'cases,',
  names.size,
  'unique sources plus edge cases matched',
);
const entry =
  '2024-02-29 * Café ; lunch\n  Expenses:Food  12.34 USD\n  Assets:Cash\n';
for (const count of [1000, 10000, 100000]) {
  const source = { name: 'synthetic', text: entry.repeat(count) };
  const samples = [[], []];
  for (let run = 0; run < 9; run++) {
    for (const i of run % 2 ? [1, 0] : [0, 1]) {
      global.gc();
      const start = performance.now();
      const rows = i ? candidate(source) : [...baseline(source)];
      const elapsed = performance.now() - start;
      if (rows.length !== count * 3 + 1) throw Error('missing lines');
      if (run >= 2) samples[i].push(elapsed);
    }
  }
  console.log(
    count,
    'transactions, median ms (existing, Peggy)',
    samples.map((times) => times.sort((a, b) => a - b)[3].toFixed(2)),
  );
}
