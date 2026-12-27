import {
  createRootRoute,
  HeadContent,
  Link,
  Scripts,
} from '@tanstack/react-router';
import theme from '../dashboard.css?url';
import styles from '../styles.css?url';

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'jledger · Journal explorer' },
      {
        name: 'description',
        content:
          'A private, local-first explorer for plain text accounting journals.',
      },
    ],
    links: [
      { rel: 'stylesheet', href: styles },
      { rel: 'icon', href: import.meta.env.BASE_URL + 'favicon.svg' },
      { rel: 'stylesheet', href: theme },
    ],
  }),
  notFoundComponent: () => (
    <main className="p-6">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <Link className="underline" to="/">
        Return to the journal explorer
      </Link>
    </main>
  ),
  shellComponent: ({ children }) => (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  ),
});
