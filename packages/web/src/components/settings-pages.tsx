import type { Summary } from '../journal-engine';
import { pages } from '../workspace-pages';
import { Button } from './ui/button';
import { Money } from './money';
import './settings-pages.css';

export interface Preferences {
  showFileNames: boolean;
  allowDrop: boolean;
  highContrast: boolean;
  largeText: boolean;
  includeSubaccounts: boolean;
  spendingDisplay: 'charts' | 'tables';
  startPage: string;
}

export const defaultPreferences: Preferences = {
  showFileNames: true,
  allowDrop: true,
  highContrast: false,
  largeText: false,
  includeSubaccounts: true,
  spendingDisplay: 'charts',
  startPage: '/',
};

interface SettingsProps {
  preferences: Preferences;
  onChange: (next: Preferences) => void;
  summary: Summary;
  path: string;
  local: boolean;
  offline: boolean;
}

function SwitchRow({
  label,
  help,
  checked,
  onChange,
}: {
  label: string;
  help: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="preference-row">
      <span>
        <strong>{label}</strong>
        <small>{help}</small>
      </span>
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

function Session({
  summary,
  local,
  offline,
}: Pick<SettingsProps, 'summary' | 'local' | 'offline'>) {
  const hasFiles = summary.names.length > 0;
  return (
    <section className="panel settings-session" aria-labelledby="session-title">
      <h2 id="session-title">Current session</h2>
      <dl>
        <div>
          <dt>Journal source</dt>
          <dd>
            {!hasFiles
              ? 'No files open'
              : local
                ? 'Local server'
                : 'On this device'}
          </dd>
        </div>
        <div>
          <dt>Open files</dt>
          <dd>{summary.names.length.toLocaleString()}</dd>
        </div>
        <div>
          <dt>Transactions</dt>
          <dd>
            {summary.diagnosticCount
              ? 'Reports paused'
              : hasFiles
                ? summary.transactionCount.toLocaleString()
                : '—'}
          </dd>
        </div>
        <div>
          <dt>Offline app</dt>
          <dd>{offline ? 'Ready' : 'Not ready'}</dd>
        </div>
      </dl>
      <p>
        Only the app is cached for offline use. Reopen imported files after a
        refresh.
      </p>
      {hasFiles &&
        (summary.diagnosticCount ? (
          <a href="#/journal/diagnostics">Review diagnostics →</a>
        ) : (
          <a href="#/journal/files">View open files →</a>
        ))}
    </section>
  );
}

export function SettingsPages({
  preferences,
  onChange,
  summary,
  path,
  local,
  offline,
}: SettingsProps) {
  const change = (fields: Partial<Preferences>) =>
    onChange({ ...preferences, ...fields });
  return (
    <div className="settings-pages">
      {path === '/settings/general' && (
        <>
          <Session summary={summary} local={local} offline={offline} />
          <section
            className="panel preferences"
            aria-labelledby="workspace-preferences"
          >
            <h2 id="workspace-preferences">Workspace</h2>
            <SwitchRow
              label="Show file names in the sidebar"
              help="Hide names here when sharing your screen. Other pages can still show file names."
              checked={preferences.showFileNames}
              onChange={(showFileNames) => change({ showFileNames })}
            />
            <SwitchRow
              label="Allow drag and drop"
              help="Drop files anywhere in the workspace to replace the open journals. The import buttons are always available."
              checked={preferences.allowDrop}
              onChange={(allowDrop) => change({ allowDrop })}
            />
          </section>
        </>
      )}
      {path === '/settings/appearance' && (
        <section
          className="panel preferences"
          aria-labelledby="reading-options"
        >
          <h2 id="reading-options">Reading options</h2>
          <SwitchRow
            label="Larger text"
            help="Increase the size of report labels, controls and captions."
            checked={preferences.largeText}
            onChange={(largeText) => change({ largeText })}
          />
          <SwitchRow
            label="Higher contrast"
            help="Darken secondary text and borders to make rows easier to distinguish."
            checked={preferences.highContrast}
            onChange={(highContrast) => change({ highContrast })}
          />
          <figure className="preference-preview">
            <figcaption>Example transactions</figcaption>
            <div>
              <span>Salary</span>
              <Money commodity="USD" quantity="3200" showPlus />
            </div>
            <div>
              <span>Groceries</span>
              <Money commodity="USD" quantity="-74.25" />
            </div>
          </figure>
        </section>
      )}
      {path === '/settings/defaults' && (
        <section
          className="panel preferences"
          aria-labelledby="report-defaults"
        >
          <h2 id="report-defaults">Report defaults</h2>
          <label className="preference-row">
            <span>
              <strong>Start page</strong>
              <small>
                Open this report after importing files from Overview. A direct
                link keeps its destination.
              </small>
            </span>
            <select
              aria-label="Start page"
              value={preferences.startPage}
              onChange={(e) => change({ startPage: e.target.value })}
            >
              {Object.entries(pages)
                .filter(
                  ([route, page]) =>
                    page.section !== 'settings' && route !== '/reports',
                )
                .map(([route, page]) => (
                  <option key={route} value={route}>
                    {page.label}
                  </option>
                ))}
            </select>
          </label>
          <SwitchRow
            label="Include subaccounts"
            help="Show parent balances with their descendants in All accounts. You can also change this on that page."
            checked={preferences.includeSubaccounts}
            onChange={(includeSubaccounts) => change({ includeSubaccounts })}
          />
          <label className="preference-row">
            <span>
              <strong>Spending display</strong>
              <small>
                Choose the layout for categories and monthly spending on
                Overview and Spending.
              </small>
            </span>
            <select
              aria-label="Spending display"
              value={preferences.spendingDisplay}
              onChange={(e) =>
                change({
                  spendingDisplay:
                    e.target.value === 'tables' ? 'tables' : 'charts',
                })
              }
            >
              <option value="charts">Charts</option>
              <option value="tables">Tables</option>
            </select>
          </label>
        </section>
      )}
      <div className="settings-actions">
        <p>Changes apply in this tab until you refresh or close it.</p>
        <Button variant="outline" onClick={() => onChange(defaultPreferences)}>
          Reset all preferences
        </Button>
      </div>
    </div>
  );
}
