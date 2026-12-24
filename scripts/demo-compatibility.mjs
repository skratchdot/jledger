// Only the two bundled examples. Never accept paths to personal journals.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  balances,
  isZero,
  parseJournal,
  monthlyBudget,
} from '../packages/core/dist/index.js';

const env = { ...process.env, LC_ALL: 'C.UTF-8', TZ: 'UTC' };
for (const key of Object.keys(env))
  if (/^(LEDGER|HLEDGER)_/.test(key)) delete env[key];
function reference(executable, flag, version) {
  const run = (...args) =>
    execFileSync(executable, [flag, ...args], {
      env,
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
      timeout: 30000,
    });
  assert.match(run('--version'), version);
  return run;
}
const ledger = reference(
  process.env.LEDGER_BIN || 'ledger',
  '--args-only',
  /^Ledger 3\.3\.2-/,
);
const hledger = reference(
  process.env.HLEDGER_BIN || 'hledger',
  '--no-conf',
  /^hledger 1\.52(?:,|\s|$)/,
);

function decimal(quantity) {
  assert.match(quantity, /^-?\d+(?:\.\d+)?$/);
  const canonical = quantity.includes('.')
    ? quantity.replace(/0+$/, '').replace(/\.$/, '')
    : quantity;
  return canonical;
}
function row(account, commodity, quantity) {
  return [account, commodity, decimal(quantity)];
}
for (const name of ['hledger-demo.journal', 'paisa-demo.journal']) {
  const path = fileURLToPath(
    new URL('../packages/examples/' + name, import.meta.url),
  );
  // Keep zero postings. Ledger otherwise drops two lines from hledger-demo.
  const ids = ledger(
    '-f',
    path,
    'register',
    '--empty',
    '--format',
    '%(xact.id)\n',
  )
    .trimEnd()
    .split('\n');
  const txns = JSON.parse(hledger('-f', path, 'print', '-O', 'json'));
  const counts = [
    txns.length,
    txns.reduce((n, t) => n + t.tpostings.length, 0),
  ];
  assert.deepEqual([new Set(ids).size, ids.length], counts, name);

  // Remove lot annotations before measuring units. The examples each have
  // just one commodity per account, including the empty commodity.
  const args = ['-f', path, 'balance', '--flat', '--no-total'];
  const expected = ledger(
    ...args,
    '--format',
    '%(account)\t%(commodity(strip(amount)))\t%(quantity(strip(amount)))\n',
  )
    .trimEnd()
    .split('\n')
    .map((line) => row(...line.split('\t')))
    .sort();
  // Paisa's inferred INR postings need eight decimal places. Default CSV
  // prints four, and unitless amounts in hledger-demo use decimal commas.
  const [header, ...lines] = hledger(
    ...args,
    '-O',
    'csv',
    '--layout=bare',
    '--commodity-style',
    '1.000000000000 INR',
    '--commodity-style',
    '1.000000000000',
  )
    .trimEnd()
    .split('\n');
  assert.equal(header, '"account","commodity","balance"');
  const direct = lines
    .map((line) => {
      const fields = /^"([^"]+)","([^"]*)","([^"]+)"$/.exec(line);
      assert(fields, line);
      return row(...fields.slice(1));
    })
    .sort();
  assert.deepEqual(direct, expected, name);
  const journal = parseJournal([{ name, text: readFileSync(path, 'utf8') }]);
  assert.deepEqual(journal.diagnostics, [], name);
  assert.deepEqual(
    [
      journal.transactions.length,
      journal.transactions.reduce((n, t) => n + t.postings.length, 0),
    ],
    counts,
    name,
  );
  // Both reference balance reports suppress zero holdings by default.
  const actual = balances(journal)
    .flatMap(({ account, amounts }) =>
      amounts
        .filter((a) => !isZero(a.quantity))
        .map(({ commodity, quantity }) => row(account, commodity, quantity)),
    )
    .sort();
  assert.deepEqual(actual, expected, name);
  console.log(
    name,
    counts[0],
    'transactions,',
    counts[1],
    'postings,',
    actual.length,
    'direct balances verified',
  );
}

// Compare the six explicit targets. hledger also reports an inclusive root
// and grand total that include unplanned expenses outside this comparison.
{
  const name = 'paisa-demo.journal';
  const path = fileURLToPath(
    new URL('../packages/examples/' + name, import.meta.url),
  );
  const journal = parseJournal([{ name, text: readFileSync(path, 'utf8') }]);
  const plan = await monthlyBudget(journal, '2024-11', 'INR');
  const [header, ...lines] = hledger(
    '-f',
    path,
    'balance',
    '--budget',
    '-b',
    '2024-11-01',
    '-e',
    '2024-12-01',
    'type:X',
    '--flat',
    '-O',
    'csv',
  )
    .trimEnd()
    .split('\n');
  assert.equal(header, '"Account","2024-11","budget"');
  const expected = lines
    .filter((line) => line.startsWith('"Expenses:'))
    .map((line) => {
      const fields =
        /^"([^"]+)","(-?\d+(?:\.\d+)?)(?: INR)?","(-?\d+(?:\.\d+)?) INR"$/.exec(
          line,
        );
      assert(fields, line);
      return [fields[1], decimal(fields[3]), decimal(fields[2])];
    });
  assert.equal(expected.length, 6);
  assert.deepEqual(
    plan.rows
      .map(({ account, planned, actual }) => [
        account,
        decimal(planned),
        decimal(actual),
      ])
      .sort(),
    expected.sort(),
  );
  console.log('Paisa November 2024 budget verified against hledger');
}
