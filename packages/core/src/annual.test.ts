import { expect, it } from 'vitest';
import { annualSpending } from './annual.js';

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
