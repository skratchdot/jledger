import { createRootRoute, HeadContent, Scripts } from '@tanstack/react-router';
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
      { rel: 'stylesheet', href: theme },
    ],
  }),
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
