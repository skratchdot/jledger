import { Button } from './ui/button';

export const destinations = {
  overview: {
    label: 'Overview',
    heading: 'Your money, in focus.',
    description: 'Explore the story in your journals. It stays yours.',
    path: 'M3 3h7v10H3zM14 3h7v6h-7zM3 17h7v4H3zM14 13h7v8h-7z',
  },
  activity: {
    label: 'Activity',
    heading: 'Activity',
    description: 'Browse by posting date, payee, purchase or tag.',
    path: 'M3 12h4l3-8 4 16 3-8h4',
  },
  finances: {
    label: 'Finances',
    heading: 'Finances',
    description:
      'Review monthly cash flow and closing balances across all open journals.',
    path: 'M3 20h18M5 16v-5h3v5zm6 0V4h3v12zm6 0V8h3v8z',
  },
  accounts: {
    label: 'Accounts',
    heading: 'Every account, accounted for.',
    description: 'Browse balances and follow an account into the register.',
    path: 'M3 9h18L12 3zM5 12v6m5-6v6m4-6v6m5-6v6M3 21h18',
  },
  journal: {
    label: 'Journal',
    heading: 'Journal',
    description: 'Read the original files and filter transactions by source.',
    path: 'M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h6',
  },
};
export type Destination = keyof typeof destinations;
export function WorkspaceNav({
  view,
  onSelect,
  accountCount,
}: {
  view: Destination;
  onSelect: (id: Destination) => void;
  accountCount: number;
}) {
  return (
    <nav className="workspace-nav" aria-label="Workspace">
      {(Object.keys(destinations) as Destination[]).map((id) => (
        <Button
          key={id}
          variant="ghost"
          className={`nav-item ${view === id ? 'active' : ''}`}
          aria-current={view === id ? 'page' : undefined}
          onClick={() => onSelect(id)}
        >
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            <path d={destinations[id].path} />
          </svg>
          {destinations[id].label}
          {id === 'accounts' && <small>{accountCount}</small>}
        </Button>
      ))}
    </nav>
  );
}
