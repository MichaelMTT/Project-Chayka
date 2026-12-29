# Development status

December 29, 2026. **jsim19 owns the remaining sessions and releases. Michael is available for spot fixes.** Start with the [queue](docs/TEAM_PLAN.md). Use the [audit](docs/validation/2026-12-28-handoff.md) for reproduction, branch integration and update checks.

## Next for jsim19

1. Cleanup merged in #140. Reconcile the two schema 12 migrations in #141 before combining tester fixes with M33.
2. Integrate michael/M33-contract-audit at 1b917f8 separately. Keep this handoff when resolving status. The other trial conflict was in finishLeague in create.mts. Preserve the M33 early exit and the buffered clamp for generated starts.
3. Verify Home after M33 integration. On 5539ee2 plus the #142 fix, core.mts and Home.tsx use yearsLeft. The generated seed 26 regression in deals.test.cjs went from nine to seven. Check, 741 tests and Electron smoke passed. On supplied seed 26 the trial merge counted 33 signed extensions across 22 clubs as expiring. The contract evidence still has five estimated balances and 263 active deals to cross-check. M53 and M54 are next if external evidence blocks progress.

## Checked

Cleanup passed typecheck, formatting, all 18 skill pairs, 614 tests and Electron smoke. The quick release check advanced careers from betas 32–34. A full-size live career passed 31 CPU opening checks. The beta.33 to beta.34 update index and all five changed files verified. See the audit for limits.

No hosted run of the revised workflow or new publication. The installer remains unsigned. [Artwork and data provenance](docs/ASSETS.md) still need review.
