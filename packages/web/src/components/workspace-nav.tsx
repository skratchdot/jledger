import { useState } from 'react';
import { Button } from './ui/button';
import './workspace-nav.css';

import {
  destinations,
  sections,
  sectionPath,
  childPath,
  type Destination,
} from '../workspace-pages';
export function WorkspaceNav({
  view,
  path,
  accountCount,
}: {
  view: Destination;
  path: string;
  accountCount: number;
}) {
  const [expanded, setExpanded] = useState<Destination | null>(view);
  const [previous, setPrevious] = useState(path);
  if (previous !== path) {
    setPrevious(path);
    setExpanded(view);
  }
  return (
    <nav className="workspace-nav" aria-label="Workspace">
      {sections.map((id) => {
        const { label, icon, children } = destinations[id];
        const links = Object.entries(children);
        const open = expanded === id;
        const groupId = 'workspace-' + id;
        return (
          <div key={id} className="workspace-group">
            <div
              className={
                view === id ? 'workspace-row current' : 'workspace-row'
              }
            >
              <a
                href={'#' + sectionPath(id)}
                className="nav-item"
                aria-current={
                  path === sectionPath(id) && !(open && '' in children)
                    ? 'page'
                    : undefined
                }
                onClick={() => {
                  setExpanded(id);
                }}
              >
                <svg
                  aria-hidden="true"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.65"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                >
                  <path d={icon} />
                </svg>
                {label}
                {id === 'accounts' && <small>{accountCount}</small>}
              </a>
              {links.length > 0 && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="workspace-toggle"
                  aria-label={`${open ? 'Collapse' : 'Expand'} ${id} pages`}
                  aria-expanded={open}
                  aria-controls={groupId}
                  onClick={() => setExpanded(open ? null : id)}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M5 2.5 10.5 8 5 13.5"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </Button>
              )}
            </div>
            {links.length > 0 && (
              <div className="workspace-links" id={groupId} hidden={!open}>
                {open &&
                  links.map(([slug, name]) => {
                    const target = childPath(id, slug);
                    return (
                      <a
                        key={target}
                        href={'#' + target}
                        aria-current={path === target ? 'page' : undefined}
                      >
                        {name}
                      </a>
                    );
                  })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}
