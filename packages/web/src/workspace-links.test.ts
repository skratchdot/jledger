import { expect, it } from 'vitest';
import { readReportLink, reportLink } from './workspace-links';
it('round trips exact filter values without exposing filenames', () => {
  const filters = readReportLink(
    'account=outgoings%3Afood&payee=A%26B&tag=place&value=&commodity=&status=&realOnly=1&minimum=-0.01&month=2020-02',
    [''],
  );
  expect(filters).toMatchObject({
    account: 'outgoings:food',
    dateTo: '2020-02-29',
    payee: 'A&B',
    tag: { name: 'place', value: '' },
    status: '',
  });
  const link = reportLink('/activity/transactions', {
    ...filters,
    source: 'private.journal',
  });
  expect(link).not.toContain('private');
  expect(readReportLink(link.split('?')[1]!, [''])).toEqual(filters);
});
it.each([
  'month=2022-13',
  'source=private',
  'commodity=EUR',
  'status=pending',
  'minimum=NaN',
  'account=a&account=b',
  'dateFrom=2023-02-29',
])('rejects invalid or unsupported filters %s', (search) => {
  expect(() => readReportLink(search, ['USD'])).toThrow();
});
