# Working on jledger

- For every new task, including audits, run `git fetch origin main` and start
  from the freshly fetched `origin/main` unless the user specifies another ref.
  If the fetch fails, report it before relying on a cached checkout.
- Verify the starting SHA against the requested ref and reread AGENTS.md after
  updating. A Cloud checkout can predate changes to these instructions.
- For UI audits, run `pnpm audit:ui` and inspect fresh desktop and mobile
  screenshots. Report the SHA, viewport sizes and states inspected. Capture any
  additional requested routes separately. README images and previous screenshots
  are historical references only. Disclose blocked rendering or local changes.
- When resuming work, preserve the existing branch and local changes.
- Use mise and pnpm with the versions declared in the repository.
- Keep journals private and read-only. Use synthetic test data. Never upload
  or cache journal contents.
- Use exact money arithmetic. Flag unsupported syntax and block incomplete reports.
- Keep expensive journal processing off the UI thread and virtualize large lists.
- Run relevant checks. Test UI changes against the production build with Playwright.
- For implementation tasks, push a task branch and open or update a ready PR
  unless asked otherwise. Share the PR link and test results. Merge only on request.
