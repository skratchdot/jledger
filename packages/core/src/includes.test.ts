import { describe, expect, it } from 'vitest';
import {
  balances,
  MAX_INCLUDE_DEPTH,
  parseJournal,
  resolveIncludes,
} from './index.js';
const transaction = (description: string, amount = '1.00') =>
  `2026-01-01 ${description}\n  expenses:food  ${amount} USD\n  assets:cash\n`;

function invalid(sources: { name: string; text: string }[], code: string) {
  const journal = parseJournal(sources);
  expect(journal.diagnostics.some((d) => d.code === code)).toBe(true);
  expect(() => balances(journal)).toThrow('reports are disabled');
  return journal;
}

describe('selected-source include graphs', () => {
  it('expands nested relative includes in directive order without double-counting selected children', () => {
    const sources = [
      {
        name: 'parts/child.journal',
        text: transaction('child', '-0.10') + 'include ../sibling.journal\n',
      },
      {
        name: 'main.journal',
        text:
          transaction('before') +
          'include ./parts/child.journal ; note\n' +
          transaction('after', '0.20'),
      },
      { name: 'sibling.journal', text: transaction('sibling', '0.01') },
      { name: 'independent.journal', text: transaction('independent', '2.00') },
    ];
    const graph = resolveIncludes(sources);
    expect(graph.diagnostics).toEqual([]);
    expect(graph.entryPoints).toEqual(['main.journal', 'independent.journal']);
    expect(graph.edges.map((e) => [e.from, e.to, e.line])).toEqual([
      ['parts/child.journal', 'sibling.journal', 4],
      ['main.journal', 'parts/child.journal', 4],
    ]);
    for (const edge of graph.edges) {
      const text = sources.find((s) => s.name === edge.from)!.text;
      expect(text.slice(edge.start, edge.end)).toMatch(/^include .*\n$/);
    }
    const journal = parseJournal(sources);
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions.map((t) => t.description)).toEqual([
      'before',
      'child',
      'sibling',
      'after',
      'independent',
    ]);
    expect(journal.transactions[1]!.postings[1]).toMatchObject({
      source: { file: 'parts/child.journal', line: 3 },
      amount: { quantity: '0.10', commodity: 'USD' },
      inferred: true,
    });
    expect(
      balances(journal).find((b) => b.account === 'expenses:food')!.amounts,
    ).toEqual([{ commodity: 'USD', quantity: '3.11' }]);
  });

  it('preserves literal internal spaces and Unicode through nested includes and source spans', () => {
    const sources = [
      {
        name: 'main journal',
        text: '\uFEFFinclude ./monthly exports/child  journal ; note\r\n',
      },
      {
        name: 'monthly exports/child  journal',
        text:
          transaction('child', '0.10') +
          'include ../été records/refund journal\n',
      },
      {
        name: 'été records/refund journal',
        text: transaction('refund', '-0.03'),
      },
    ];
    const graph = resolveIncludes(sources);
    expect(graph.diagnostics).toEqual([]);
    expect(graph.entryPoints).toEqual(['main journal']);
    expect(graph.edges.map((edge) => edge.to)).toEqual([
      'monthly exports/child  journal',
      'été records/refund journal',
    ]);
    expect(
      sources[0]!.text.slice(graph.edges[0]!.start, graph.edges[0]!.end),
    ).toBe('\uFEFFinclude ./monthly exports/child  journal ; note\r\n');
    const journal = parseJournal(sources);
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions.map((t) => t.source.file)).toEqual([
      'monthly exports/child  journal',
      'été records/refund journal',
    ]);
    expect(
      balances(journal).find((row) => row.account === 'expenses:food')!.amounts,
    ).toEqual([{ commodity: 'USD', quantity: '0.07' }]);
  });

  it('does not collapse spaces, decode names, discover files or bypass graph restrictions', () => {
    for (const target of [
      'child  journal',
      'Child journal',
      'parts dir/child journal',
      'absent dir/../child journal',
    ]) {
      invalid(
        [
          { name: 'main', text: `include ${target}\n` },
          { name: 'child journal', text: transaction('selected') },
        ],
        'include-missing',
      );
    }
    invalid(
      [
        { name: 'main journal', text: 'include child journal\n' },
        { name: 'child journal', text: 'include main journal\n' },
      ],
      'include-cycle',
    );
    invalid(
      [
        { name: 'main', text: 'include child journal\n' },
        {
          name: 'child journal',
          text: transaction('cost').replace('1.00 USD', '1 USD @@@ 2 EUR'),
        },
      ],
      'amount',
    );
  });

  it('ignores include-shaped text in comments and retains BOM/CRLF line locations', () => {
    const journal = parseJournal([
      {
        name: 'main',
        text: '\uFEFFcomment\r\ninclude missing\r\nend comment\r\n; include missing\r\ninclude child\r\n',
      },
      {
        name: 'child',
        text: '\uFEFF' + transaction('child').replaceAll('\n', '\r\n'),
      },
    ]);
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions).toHaveLength(1);
    expect(journal.transactions[0]!.source).toEqual({ file: 'child', line: 1 });
  });

  it('never guesses basenames or ignores case when resolving missing targets', () => {
    for (const name of ['other/child', 'Child']) {
      const j = invalid(
        [
          { name: 'main', text: 'include child\n' },
          { name, text: transaction('unrelated') },
        ],
        'include-missing',
      );
      expect(j.diagnostics[0]).toMatchObject({ file: 'main', line: 1 });
    }
  });

  it.each([
    '../secret',
    '/etc/passwd',
    'C:/secret',
    'https://example.com/x',
    '~/.journal',
    'a\\child',
    'child**',
    'parts/*/../child',
    'a?[x]',
    '"child"',
    '',
    'child\0',
    'child\tjournal',
    'child\u00a0journal',
    '"child journal"',
    'parts dir/../../secret',
    '/parts dir/child',
    'parts dir/$HOME/child',
    'child;other',
    'child#other',
    '$HOME/child',
    '%2e%2e/child',
  ])('rejects unsupported or escaping include path %j', (path) => {
    invalid([{ name: 'main', text: `include ${path}\n` }], 'include-path');
  });

  it('rejects normalized path collisions rather than choosing a file', () => {
    invalid(
      [
        { name: 'a/../child', text: '' },
        { name: './child', text: '' },
      ],
      'duplicate-source',
    );
  });

  it('does not normalize a missing directory or a file away through parent segments', () => {
    for (const target of ['absent/../child', 'child/../child', 'child/']) {
      invalid(
        [
          { name: 'main', text: `include ${target}\n` },
          { name: 'child', text: transaction('child') },
        ],
        'include-missing',
      );
    }
    invalid(
      [
        { name: 'child', text: '' },
        { name: 'child/nested', text: '' },
      ],
      'source-path',
    );
  });

  it('diagnoses self cycles, rooted cycles and rootless cycles', () => {
    invalid([{ name: 'a', text: 'include a\n' }], 'include-cycle');
    for (const rooted of [false, true]) {
      const sources = [
        { name: 'a', text: 'include b\n' },
        { name: 'b', text: 'include a\n' },
      ];
      if (rooted) sources.unshift({ name: 'main', text: 'include a\n' });
      invalid(sources, 'include-cycle');
    }
  });

  it('expands one copy per directive even for normalized paths and shared children', () => {
    for (const sources of [
      [
        { name: 'main', text: 'include child\ninclude ./child\n' },
        { name: 'child', text: transaction('child') },
      ],
      [
        { name: 'a', text: 'include child\n' },
        { name: 'b', text: 'include child\n' },
        { name: 'child', text: transaction('child') },
      ],
    ]) {
      const journal = parseJournal(sources);
      expect(journal.diagnostics).toEqual([]);
      expect(journal.transactions.map((t) => t.source)).toEqual([
        { file: 'child', line: 1 },
        { file: 'child', line: 1 },
      ]);
      expect(balances(journal)).toContainEqual({
        account: 'expenses:food',
        amounts: [{ quantity: '2.00', commodity: 'USD' }],
      });
    }
  });

  it('resolves the same source in its current context every time', () => {
    const journal = parseJournal([
      {
        name: 'main',
        text: 'Y2024\ninclude child journal\nY2025\ninclude ./child journal\n',
      },
      {
        name: 'child journal',
        text: '1/1 Annual\n  expenses:fee  1 USD\n  assets:bank\n',
      },
    ]);
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions.map((t) => t.date)).toEqual([
      '2024-01-01',
      '2025-01-01',
    ]);
  });

  it('bounds expansion count and repeated text before interpreting transactions', () => {
    const chain = Array.from({ length: 16 }, (_, i) => ({
      name: String(i),
      text: i === 15 ? transaction('leaf') : `include ${i + 1}\n`.repeat(2),
    }));
    for (const sources of [
      chain,
      [
        { name: 'main', text: 'include child\n'.repeat(18) },
        { name: 'child', text: ';'.repeat(1024 * 1024) },
      ],
    ]) {
      const journal = invalid(sources, 'include-limit');
      expect(journal.transactions).toEqual([]);
      expect(journal.diagnostics).toHaveLength(1);
    }
  });

  it('accepts many independent journals and still detects disconnected cycles', () => {
    const files = Array.from({ length: 10000 }, (_, i) => ({
      name: `entry-${i}`,
      text: i === 9999 ? transaction('last') : '',
    }));
    const journal = parseJournal(files);
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions).toHaveLength(1);
    invalid(
      [
        ...files,
        { name: 'a', text: 'include b' },
        { name: 'b', text: 'include a' },
      ],
      'include-cycle',
    );
  });

  it.each(['literal', 'wildcard', 'folders'])(
    'reads every unique file in a large %s bundle',
    (mode) => {
      const files = Array.from({ length: 10000 }, (_, i) => ({
        name: `parts/${i}/entry`,
        text: transaction(`entry ${i}`),
      }));
      const text =
        mode === 'wildcard'
          ? 'include parts/*/entry'
          : files
              .map(
                ({ name }) =>
                  'include ' +
                  (mode === 'folders' ? name.replace('entry', '*') : name),
              )
              .join('\n');
      const journal = parseJournal([{ name: 'main', text }, ...files]);
      expect(journal.diagnostics).toEqual([]);
      expect(journal.transactions).toHaveLength(files.length);
      expect(journal.transactions.at(-1)?.description).toBe('entry 9999');
    },
  );

  it('charges only visits after the first, including empty targets', () => {
    const bundle = (count: number) => [
      { name: 'root', text: 'include leaf\n'.repeat(count) },
      { name: 'leaf', text: '' },
    ];
    expect(resolveIncludes(bundle(8193)).diagnostics).toEqual([]);
    invalid(bundle(8194), 'include-limit');
  });

  it('bounds depth and invalid directive diagnostics without stack overflow or incomplete reports', () => {
    const chain = (count: number) =>
      Array.from({ length: count }, (_, i) => ({
        name: `${i}`,
        text: i + 1 === count ? transaction('leaf') : `include ${i + 1}\n`,
      }));
    expect(parseJournal(chain(MAX_INCLUDE_DEPTH)).diagnostics).toEqual([]);
    invalid(chain(MAX_INCLUDE_DEPTH + 1), 'include-limit');
    invalid(
      [{ name: 'main', text: 'include missing\n'.repeat(8193) }],
      'include-limit',
    );
  });

  it('does not infer postings across include boundaries or hide unsupported child syntax', () => {
    invalid(
      [
        {
          name: 'main',
          text: '2026-01-01 Broken\n  a  1 USD\ninclude child\n',
        },
        { name: 'child', text: '  b\n' },
      ],
      'postings',
    );
    const journal = invalid(
      [
        { name: 'main', text: 'include child\n' },
        {
          name: 'child',
          text: transaction('cost').replace('1.00 USD', '1 USD @@@ 2 EUR'),
        },
      ],
      'amount',
    );
    expect(journal.diagnostics[0]!.file).toBe('child');
  });
});

describe('selected wildcard includes', () => {
  it('expands each match in code point order with local context and repeat provenance', () => {
    const sources = [
      {
        name: 'parent/main',
        text: 'Y2024\ninclude ../parts/?/*.journal ; first\nY2025\ninclude ../parts/a/a*.journal',
      },
      ...['💡', 'Ａ', 'b', 'a'].map((name) => ({
        name: 'parts/a/' + name + '.journal',
        text: '1/1 ' + name + '\n  A  1 USD\n  B',
      })),
    ];
    const journal = parseJournal(sources);
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions.map((t) => [t.description, t.date])).toEqual([
      ['a', '2024-01-01'],
      ['b', '2024-01-01'],
      ['Ａ', '2024-01-01'],
      ['💡', '2024-01-01'],
      ['a', '2025-01-01'],
    ]);
    expect(resolveIncludes(sources).edges.map((e) => e.line)).toEqual([
      2, 2, 2, 2, 4,
    ]);
    expect(journal.transactions.at(-1)!.source).toEqual({
      file: 'parts/a/a.journal',
      line: 1,
    });
  });
  it('matches within individual segments and requires an explicit leading dot', () => {
    const graph = resolveIncludes([
      {
        name: 'main',
        text: 'include p/*?*.journal\ninclude p/.*.journal\ninclude p/?.journal',
      },
      ...['.a', 'sub/a', 'a', '😀', 'aa'].map((name) => ({
        name: 'p/' + name + '.journal',
        text: '',
      })),
    ]);
    expect(graph.diagnostics).toEqual([]);
    expect(graph.edges.map((e) => e.to)).toEqual([
      'p/a.journal',
      'p/aa.journal',
      'p/😀.journal',
      'p/.a.journal',
      'p/a.journal',
      'p/😀.journal',
    ]);
    expect(graph.entryPoints).toEqual(['main', 'p/sub/a.journal']);
  });
  it('stops pathological wildcard retries before parsing any reports', () => {
    const journal = invalid(
      [
        { name: 'main', text: 'include p/*' + 'a'.repeat(5000) + 'b' },
        { name: 'p/' + 'a'.repeat(10000), text: transaction('unreachable') },
      ],
      'include-limit',
    );
    expect(journal.diagnostics[0]?.message).toContain('wildcard comparisons');
    expect(journal.transactions).toEqual([]);
  });

  it('rejects cycles, missing matches, traversal and excessive fan-out before interpretation', () => {
    invalid([{ name: 'main', text: 'include m*' }], 'include-cycle');
    for (const target of ['absent/../p/*', 'p/missing*', 'p/*/', 'p/*/.'])
      invalid(
        [
          { name: 'main', text: 'include ' + target },
          { name: 'p/file', text: transaction('a') },
        ],
        'include-missing',
      );
    invalid([{ name: 'main', text: 'include ../p/*' }], 'include-path');
    const journal = invalid(
      [
        { name: 'main', text: 'include p/*\n'.repeat(10) },
        ...Array.from({ length: 1024 }, (_, i) => ({
          name: 'p/' + i,
          text: '',
        })),
      ],
      'include-limit',
    );
    expect(journal.transactions).toEqual([]);
    expect(journal.diagnostics[0]?.line).toBe(10);
  });
});

describe('explicit journal reader', () => {
  it('resolves relative to the including file without changing source spans or scopes', () => {
    const text =
      'apply account home\ninclude journal:parts/a b.journal ; local\n';
    const sources = [
      { name: 'root/main', text },
      { name: 'root/parts/a b.journal', text: transaction('Meal') },
    ];
    const graph = resolveIncludes(sources);
    expect(graph.entryPoints).toEqual(['root/main']);
    expect(graph.edges).toHaveLength(1);
    const edge = graph.edges[0]!;
    expect(text.slice(edge.start, edge.end).trim()).toBe(
      'include journal:parts/a b.journal ; local',
    );
    const journal = parseJournal(sources);
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions[0]?.postings[0]?.account).toBe(
      'home:expenses:food',
    );
  });
  it.each([
    'journal:',
    'journal: child',
    'journal:../child',
    'journal:/child',
    'journal:journal:child',
    'journal:csv:child',
    'journal:https://example.invalid',
    'journal:**/child',
    'journal:"child"',
    "journal:'child'",
    'JOURNAL:child',
    'csv:child',
  ])('rejects %s even with a matching child', (target) => {
    invalid(
      [
        { name: 'main', text: 'include ' + target },
        { name: 'child', text: transaction('Child') },
      ],
      'include-path',
    );
  });
  it('requires a selected file and detects cycles through the prefix', () => {
    invalid(
      [{ name: 'main', text: 'include journal:child' }],
      'include-missing',
    );
    invalid([{ name: 'main', text: 'include journal:main' }], 'include-cycle');
  });
});
