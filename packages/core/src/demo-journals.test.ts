import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { balances, isZero, parseJournal } from './index.js';

// Direct account, commodity and quantity from Ledger 3.3.2, independently
// verified against hledger 1.52 by scripts/demo-compatibility.mjs.
const examples = [
  {
    name: 'hledger-demo.journal',
    transactions: 1037,
    postings: 3206,
    direct: [
      ['Assets:US:BofA:Checking', 'USD', '596.05'],
      ['Assets:US:ETrade:Cash', 'USD', '5120.5'],
      ['Assets:US:ETrade:GLD', 'GLD', '70'],
      ['Assets:US:ETrade:ITOT', 'ITOT', '17'],
      ['Assets:US:ETrade:VEA', 'VEA', '36'],
      ['Assets:US:ETrade:VHT', 'VHT', '294'],
      ['Assets:US:Hoogle:Vacation', 'VACHR', '337.26'],
      ['Assets:US:Vanguard:Cash', 'USD', '-0.02'],
      ['Assets:US:Vanguard:RGAGX', 'RGAGX', '489.957'],
      ['Assets:US:Vanguard:VBMPX', 'VBMPX', '309.95'],
      ['Equity:Opening-Balances', 'USD', '-3077.7'],
      ['Expenses', '', '1'],
      ['Expenses:Financial:Commissions', 'USD', '340.1'],
      ['Expenses:Financial:Fees', 'USD', '136'],
      ['Expenses:Food:Alcohol', 'USD', '22.35'],
      ['Expenses:Food:Coffee', 'USD', '83.72'],
      ['Expenses:Food:Groceries', 'USD', '6014.38'],
      ['Expenses:Food:Restaurant', 'USD', '12968.53'],
      ['Expenses:Health:Dental:Insurance', 'USD', '211.7'],
      ['Expenses:Health:Life:GroupTermLife', 'USD', '1775.36'],
      ['Expenses:Health:Medical:Insurance', 'USD', '1998.74'],
      ['Expenses:Health:Vision:Insurance', 'USD', '3087.9'],
      ['Expenses:Home:Electricity', 'USD', '2145'],
      ['Expenses:Home:Internet', 'USD', '2640.8'],
      ['Expenses:Home:Rent', 'USD', '79200'],
      ['Expenses:Taxes:Y2012:US:CityNYC', 'USD', '4547.92'],
      ['Expenses:Taxes:Y2012:US:Federal', 'USD', '28216.87'],
      ['Expenses:Taxes:Y2012:US:Federal:PreTax401k', 'IRAUSD', '17000'],
      ['Expenses:Taxes:Y2012:US:Medicare', 'USD', '2772.12'],
      ['Expenses:Taxes:Y2012:US:SDI', 'USD', '29.12'],
      ['Expenses:Taxes:Y2012:US:SocSec', 'USD', '7000.04'],
      ['Expenses:Taxes:Y2012:US:State', 'USD', '9828.56'],
      ['Expenses:Taxes:Y2013:US:CityNYC', 'USD', '4547.92'],
      ['Expenses:Taxes:Y2013:US:Federal', 'USD', '28177.81'],
      ['Expenses:Taxes:Y2013:US:Federal:PreTax401k', 'IRAUSD', '17500'],
      ['Expenses:Taxes:Y2013:US:Medicare', 'USD', '2772.12'],
      ['Expenses:Taxes:Y2013:US:SDI', 'USD', '29.12'],
      ['Expenses:Taxes:Y2013:US:SocSec', 'USD', '7000.04'],
      ['Expenses:Taxes:Y2013:US:State', 'USD', '9809.28'],
      ['Expenses:Taxes:Y2014:US:CityNYC', 'USD', '3673.32'],
      ['Expenses:Taxes:Y2014:US:Federal', 'USD', '22321.32'],
      ['Expenses:Taxes:Y2014:US:Federal:PreTax401k', 'IRAUSD', '17500'],
      ['Expenses:Taxes:Y2014:US:Medicare', 'USD', '2239.02'],
      ['Expenses:Taxes:Y2014:US:SDI', 'USD', '23.52'],
      ['Expenses:Taxes:Y2014:US:SocSec', 'USD', '5912.34'],
      ['Expenses:Taxes:Y2014:US:State', 'USD', '7666.68'],
      ['Expenses:Transport:Tram', 'USD', '3720'],
      ['Income:US:ETrade:Gains', 'USD', '-373.34'],
      ['Income:US:Federal:PreTax401k', 'IRAUSD', '-52000'],
      ['Income:US:Hoogle:GroupTermLife', 'USD', '-1775.36'],
      ['Income:US:Hoogle:Match401k', 'USD', '-26000'],
      ['Income:US:Hoogle:Salary', 'USD', '-336922.74'],
      ['Income:US:Hoogle:Vacation', 'VACHR', '-337.26'],
      ['Liabilities:US:Chase:Slate', 'USD', '-2891.85'],
      ['assets:cash', '', '-582.36'],
      ['expenses:rent', '', '582.36'],
    ],
  },
  {
    name: 'paisa-demo.journal',
    transactions: 2333,
    postings: 4666,
    direct: [
      ['Assets:Checking:SBI', 'INR', '1389.98560705'],
      ['Assets:Debt:ABCBF', 'ABCBF', '15403.0801'],
      ['Assets:Debt:EPF', 'INR', '3817535.3284'],
      ['Assets:Debt:NPS:HDFC:E', 'NPS_HDFC_E', '68306.2616'],
      ['Assets:Equity:NIFTY', 'NIFTY', '14870.898'],
      ['Assets:Equity:NPS:HDFC:C', 'NPS_HDFC_C', '17859.7475'],
      ['Assets:Equity:NPS:HDFC:G', 'NPS_HDFC_G', '12124.8859'],
      ['Assets:Equity:PPFAS', 'PPFAS', '21835.8548'],
      ['Assets:House', 'APT', '1'],
      ['Expenses:Clothing', 'INR', '161600'],
      ['Expenses:Food', 'INR', '616200'],
      ['Expenses:Interest:Homeloan', 'INR', '1161340.7023'],
      ['Expenses:Rent', 'INR', '1841200'],
      ['Expenses:Restaurants', 'INR', '232700'],
      ['Expenses:Shopping', 'INR', '288000'],
      ['Expenses:Tax', 'INR', '6394849.9993'],
      ['Expenses:Utilities', 'INR', '248900'],
      ['Income:Interest:EPF', 'INR', '-1150975.3284'],
      ['Income:Salary:Acme', 'INR', '-5251750.0031767'],
      ['Income:Salary:Globex', 'INR', '-16969583.337926'],
      ['Liabilities:Homeloan', 'INR', '28659.2977'],
    ],
  },
];
for (const { name, transactions, postings, direct } of examples) {
  it(name + ' matches both reference ledgers without rounding', () => {
    const text = readFileSync(
      new URL('../../examples/' + name, import.meta.url),
      'utf8',
    );
    const journal = parseJournal([{ name, text }]);
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions).toHaveLength(transactions);
    expect(
      journal.transactions.reduce((n, t) => n + t.postings.length, 0),
    ).toBe(postings);
    const rows = balances(journal).flatMap(({ account, amounts }) =>
      amounts
        .filter((a) => !isZero(a.quantity))
        .map(({ commodity, quantity }) => [
          account,
          commodity,
          quantity.includes('.')
            ? quantity.replace(/0+$/, '').replace(/\.$/, '')
            : quantity,
        ]),
    );
    expect(rows.sort()).toEqual(direct);
  });
}
