# Development status

December 29, 2026. **jsim19 owns the remaining sessions and releases. Michael is available for spot fixes.** Start with the [queue](docs/TEAM_PLAN.md). Use the [audit](docs/validation/2026-12-28-handoff.md) for reproduction, branch integration and update checks.

## Next for jsim19

1. Cleanup merged in #140. Review michael/fix-tester-market for the [tester fixes](changes/tester-market.md). Both this branch and M33 claim schema 12. Give the second migration a new version and test upgrades from both before release.
2. Integrate michael/M33-contract-audit at 1b917f8 separately. Keep this handoff when resolving status. The other trial conflict was in finishLeague in create.mts. Preserve the M33 early exit and the buffered clamp for generated starts.
3. Fix Home's expiring count before promoting M33. On supplied seed 26 the trial merge counted 33 signed extensions across 22 clubs as expiring. The contract evidence still has five estimated balances and 263 active deals to cross-check. M53 and M54 are next if external evidence blocks progress.

## Checked

Tester branch passed npm run check, 745 tests and Electron smoke including affiliate lines. Supplied seed 26 Edmonton accepted MacKinnon, Makar and two firsts for McDavid with Makar consent and 10% retained on Makar. The same players alone fell short. Three quick seasons (seeds 26–28) showed 38–48 eligible offer sheets on opening day. Longer market balance is unverified. Across 1,600 live games including [2033 playoff proxies](docs/validation/toronto-playoff-shots.json), the largest shot gap was 35. The original save was unavailable.

Cleanup passed typecheck, formatting, all 18 skill pairs, 614 tests and Electron smoke. The quick release check advanced careers from betas 32–34. A full-size live career passed 31 CPU opening checks. The beta.33 to beta.34 update index and all five changed files verified. See the audit for limits.

PR #140 passed hosted CI. No new publication. The installer remains unsigned. [Artwork and data provenance](docs/ASSETS.md) still need review.
