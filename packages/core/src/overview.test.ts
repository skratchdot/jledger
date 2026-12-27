import { expect, it } from 'vitest';
import { percentage } from './decimal.js';
import { spendingMix } from './overview.js';
it('rounds percentage ties away from zero and omits meaningless rates', () => {
  expect(percentage('0.0015', '1')).toBe('0.2');
  expect(percentage('-0.0015', '1')).toBe('-0.2');
  expect(percentage('9007199254740993.111', '30023997515803310.370')).toBe(
    '30.0',
  );
  expect(percentage('1', '-1')).toBeNull();
  expect(percentage('1', '0')).toBeNull();
});
it('groups branches and refunds once and exposes the next level on selection', () => {
  const groups = new Map([
    ['Costs:Trips', '20'],
    ['Costs:Trips:Flight', '100'],
    ['Costs:Trips:Hotel', '-10'],
  ]);
  expect(spendingMix(groups, '')).toEqual({
    total: '110',
    rows: [{ account: 'Costs:Trips', value: '110', share: '100.0' }],
  });
  expect(spendingMix(groups, 'Costs:Trips').rows.map((r) => r.account)).toEqual(
    ['Costs:Trips:Flight', 'Costs:Trips'],
  );
  groups.set('Costs', '2');
  expect(spendingMix(groups, '').rows).toEqual([
    { account: 'Costs', value: '112', share: '100.0' },
  ]);
});
it('bounds the legend and excludes non-positive categories', () => {
  const mix = spendingMix(
    new Map(Array.from({ length: 10 }, (_, i) => ['Out:' + i, String(i - 2)])),
    '',
  );
  expect(mix.total).toBe('28');
  expect(mix.rows).toHaveLength(6);
  expect(mix.rows.at(-1)).toEqual({ account: '', value: '3', share: '10.7' });
});
