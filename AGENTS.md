# Working on jledger

- For each new Cloud task, use the existing checkout only to fetch and create
  a separate worktree. Run `git fetch origin main`, then
  `git worktree add --no-track -b codex/<task> /workspace/jledger-<task> origin/main`
  with a unique task name. Use another base only when explicitly requested.
- Work in the new worktree. Verify HEAD matches the fetched base and reread
  AGENTS.md there before starting. If setup fails, report the blocker instead
  of working from a cached checkout.
- Resume an existing task in its own worktree and branch, preserving local changes.
- Use mise and pnpm with the versions declared in the repository.
- Keep journals private and read-only. Use synthetic test data. Never upload
  or cache journal contents.
- Use exact money arithmetic. Flag unsupported syntax and block incomplete reports.
- Keep expensive journal processing off the UI thread and virtualize large lists.
- Run relevant checks. Test UI changes against the production build with Playwright.
- For implementation tasks, push a task branch and open or update a ready PR
  unless asked otherwise. Share the PR link and test results. Merge only on request.
