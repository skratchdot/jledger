export const destinations = {
  overview: {
    label: 'Overview',
    description: 'Income, spending and savings across your journals.',
    icon: 'M3 3h7v10H3zM14 3h7v6h-7zM3 17h7v4H3zM14 13h7v8h-7z',
    children: {},
  },
  activity: {
    label: 'Activity',
    description: 'Browse by posting date, payee, purchase or tag.',
    icon: 'M3 12h4l3-8 4 16 3-8h4',
    children: {
      transactions: 'Transactions',
      calendar: 'Calendar',
      payees: 'Payees',
      tags: 'Tags',
    },
  },
  finances: {
    label: 'Finances',
    description:
      'Review monthly cash flow and closing balances across all open journals.',
    icon: 'M3 20h18M5 16v-5h3v5zm6 0V4h3v12zm6 0V8h3v8z',
    children: {
      income: 'Income',
      spending: 'Spending',
      'cash-flow': 'Cash flow',
      savings: 'Savings',
    },
  },
  accounts: {
    label: 'Accounts',
    description: 'Browse balances and follow an account into the register.',
    icon: 'M3 9h18L12 3zM5 12v6m5-6v6m4-6v6m5-6v6M3 21h18',
    children: {
      '': 'All accounts',
      assets: 'Assets',
      liabilities: 'Liabilities',
      'net-worth': 'Net worth',
    },
  },
  investments: {
    label: 'Investments',
    description: 'Explore holdings, performance and prices.',
    icon: 'M3 4v16h18M6 15l5-6 4 3 6-8M16 4h5v5',
    children: {
      '': 'Portfolio',
      holdings: 'Holdings',
      performance: 'Performance',
      prices: 'Prices',
    },
  },
  reports: {
    label: 'Reports',
    description: 'Compare financial statements and budgets.',
    icon: 'M12 3v9h9a9 9 0 1 1-9-9zM16 3a8 8 0 0 1 5 5h-5z',
    children: {
      'income-statement': 'Income statement',
      'balance-sheet': 'Balance sheet',
      budget: 'Budget',
      custom: 'Custom reports',
    },
  },
  journal: {
    label: 'Journal',
    description: 'Read the original files and filter transactions by source.',
    icon: 'M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h6',
    children: { files: 'Files', source: 'Source', diagnostics: 'Diagnostics' },
  },
  settings: {
    label: 'Settings',
    description: 'Manage display preferences, defaults and privacy.',
    icon: 'M3 6h4m4 0h10M3 12h11m4 0h3M3 18h5m4 0h9M7 4h4v4H7zM14 10h4v4h-4zM8 16h4v4H8z',
    children: {
      general: 'General',
      appearance: 'Appearance',
      defaults: 'Defaults',
      privacy: 'Privacy',
    },
  },
};
export type Destination = keyof typeof destinations;
export const sections = Object.keys(destinations) as Destination[];
export const sectionPath = (id: Destination) =>
  id === 'overview' ? '/' : '/' + id;
export const childPath = (id: Destination, slug: string) =>
  slug ? sectionPath(id) + '/' + slug : sectionPath(id);
export const pages: Record<string, { label: string; section: Destination }> =
  Object.create(null);
for (const section of sections) {
  const { label, children } = destinations[section];
  pages[sectionPath(section)] = { label, section };
  for (const [slug, name] of Object.entries(children)) {
    pages[childPath(section, slug)] = { label: name, section };
  }
}

export const planned = new Set([
  '/accounts/assets',
  '/accounts/liabilities',
  '/investments',
  '/investments/performance',
  '/reports/income-statement',
  '/reports/custom',
  '/settings/general',
  '/settings/defaults',
  '/settings/appearance',
]);
export function isStandalone(path: string) {
  return (
    !pages[path] ||
    planned.has(path) ||
    path === '/reports' ||
    path.startsWith('/settings')
  );
}
