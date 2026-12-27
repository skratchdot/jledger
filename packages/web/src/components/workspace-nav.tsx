import { Dialog } from '@base-ui/react/dialog';
import { useEffect, useState } from 'react';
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
  actions,
  view,
  path,
  accountCount,
}: {
  actions: React.ReactNode;
  view: Destination;
  path: string;
  accountCount: number;
}) {
  const [mobile, setMobile] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 700px)');
    const update = () => {
      setMobile(query.matches);
      setMenuOpen(false);
    };
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  const [expanded, setExpanded] = useState<Destination | null>(view);
  const [previous, setPrevious] = useState(path);
  if (previous !== path) {
    setMenuOpen(false);
    setPrevious(path);
    setExpanded(view);
  }
  const navigation = (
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
                  setMenuOpen(false);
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
                        onClick={() => setMenuOpen(false)}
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

  if (!mobile) return navigation;
  return (
    <Dialog.Root open={menuOpen} onOpenChange={setMenuOpen}>
      <Dialog.Trigger className="menu-button" aria-label="Open navigation">
        <svg
          aria-hidden="true"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M3 6h18M3 12h18M3 18h18" />
        </svg>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="menu-backdrop" />
        <Dialog.Popup className="workspace-drawer">
          <div className="drawer-heading">
            <Dialog.Title>Workspace</Dialog.Title>
            <Dialog.Close className="menu-button" aria-label="Close navigation">
              <svg
                aria-hidden="true"
                width="24"
                height="24"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </Dialog.Close>
          </div>
          {navigation}
          <div
            className="drawer-actions"
            onClickCapture={() => setMenuOpen(false)}
          >
            {actions}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
