# Contributing

jsim19 leads planned work and release batches. Michael handles individual bug fixes.

1. Use the [team plan](docs/TEAM_PLAN.md) for ownership and order. Branch from current main as owner/session-topic. Keep each pull request focused.
2. Follow the [architecture](docs/ARCHITECTURE.md). Reproduce the problem, add a regression check and describe the before and after results.
3. Run `npm run check` for TypeScript, control flow, skill sync and formatting. Use `npm run format` to fix layout. Run `npm run test:js` and add `npm run smoke` for startup, storage or UI changes.
4. Add a [change note](changes/README.md). After committing, run `node scripts/release-check.mjs --quick` for earlier careers, engine compatibility and overlapping PRs. Report gaps and warnings.
5. PR CI builds and tests the proposed merge. Main repeats the lightweight checks. Use PRs for product changes. Group related changes into a tester release with a stated test scenario. Publish runs the complete validation on main and packages the renderer it tested.

Keep credentials, personal paths and the supplied asset folder out of Git.
