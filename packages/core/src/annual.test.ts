import { expect, it } from 'vitest';
import { annualSpending, annualStacks } from './annual.js';

it('nets refunds within each calendar year without inventing gaps or losing precision', () => {
  expect(
    annualSpending([
      { month: '2001-09', value: '9007199254740993.10' },
      { month: '2001-12', value: '-0.001' },
      { month: '2002-01', value: '-1.25' },
      { month: '2025-01', value: '0' },
    ]),
  ).toEqual([
    { year: '2001', value: '9007199254740993.099' },
    { year: '2002', value: '-1.25' },
    { year: '2025', value: '0' },
  ]);
});

it('keeps the same categories across years and separates residual refunds', () => {
  const accounts = new Map(
    Object.entries({
      'out:a:x': '9007199254740993.10',
      'out:a:y': '0.001',
      'out:b': '20',
      'out:c': '30',
      'out:d': '40',
      'out:e': '50',
      'out:f': '60',
      'out:g': '1',
      'out:h': '-2',
    }),
  );
  const stacks = annualStacks(
    new Map([
      ['2001', accounts],
      ['2002', new Map([['out:a:x', '-9007199254740993.101']])],
    ]),
    accounts,
    '',
  );
  expect(stacks.keys).toEqual([
    'out:a',
    'out:f',
    'out:e',
    'out:d',
    'out:c',
    'out:b',
  ]);
  expect(stacks.years['2001']).toEqual([
    '9007199254740993.101',
    '60',
    '50',
    '40',
    '30',
    '20',
    '1',
    '-2',
  ]);
  expect(stacks.years['2002']?.[0]).toBe('-9007199254740993.101');
});
