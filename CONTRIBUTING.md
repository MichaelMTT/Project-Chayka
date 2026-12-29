# Contributing

jsim19 leads planned work and release batches. Michael handles individual bug fixes.

1. Use the [team plan](docs/TEAM_PLAN.md) for ownership and order. Branch from current main as owner/session-topic. Keep each pull request focused.
2. Follow the [architecture](docs/ARCHITECTURE.md). Reproduce the problem, add a regression check and describe the before and after results.
3. Run `npm run check` for TypeScript, control flow, skill sync and formatting. Use `npm run format` to fix layout. Run `npm run test:js` and add `npm run smoke` for startup, storage or UI changes.
4. Add a [change note](changes/README.md). After committing, run `node scripts/release-check.mjs --quick` for earlier careers, engine compatibility and overlapping PRs. Report gaps and warnings.
5. PR CI builds and tests the proposed merge. Main repeats the lightweight checks. Use PRs for product changes. Group related changes into a tester release with a stated test scenario. Publish runs the complete validation on main and packages the renderer it tested.

## Batch loop for collaborators and their AI

1. Fetch origin and run `node scripts/queue.mjs` with GitHub CLI authenticated. Review branches and PRs, check ownership, then claim one eligible issue on GitHub when authorized. Reuse existing work. Keep Michael on reported spot fixes and jsim19 on roadmap and releases.
2. Work on one acceptance target at a time. Follow the checks above. Record the seed, evidence, remaining gaps and change note. Commit only that issue's files locally with a subject like `#143 M53 Correct the owner review`. Never mark failed or partial work complete.
3. Run the quick release check after committing. Resolve failures before promotion. Rerun the queue and immediately continue with the next independent, authorized issue in the same batch. Skip blocked or claimed work. Keep blocked changes isolated and note the blocker. A single requested fix stays scoped to that fix.
4. At the batch boundary or session end, review the combined diff against current main, repeat applicable checks on the final tree, and update the handoff once. The collaborator's lead agent pushes the verified topic branch once and opens one focused PR. List each commit, evidence and a separate `Closes #number` line per fully addressed issue. Reference partial work with `Refs`. Leave issues open until merge. Continue the next authorized batch on a fresh branch. Never auto-merge or publish.

Keep credentials, personal paths and the supplied asset folder out of Git.
