# Development status

December 29, 2026. **jsim19 owns the remaining sessions and releases. Michael is available for spot fixes.** Start with the [queue](docs/TEAM_PLAN.md). Use the [audit](docs/validation/2026-12-28-handoff.md) for reproduction, branch integration and update checks.

## Next for jsim19

1. Repository cleanup is on main. It was reconciled with beta.36 on 90bfa1b. See [jsim19’s playtest and checks](https://github.com/MichaelMTT/Project-Chayka/blob/90bfa1b/DEVELOPMENT_STATUS.md).
2. Review the integrated M33 branch separately. It builds on 1b917f8 and the Home count from PR #175. Roster creation retains the opening adjustment and the buffered clamp for generated starts.
3. Run the supplied-data checks in the handoff audit before promoting M33. Reconcile save format 12 with PR #173 under #141 before combining those changes. Five estimated balances and 263 active deals still need independent evidence.

## Checked

M33 passed Electron smoke and save compatibility checks for betas 35–37. The career lab completed 4,710 games with no reported problems. See the [M33 validation](docs/validation/M33.md) for the supplied-data checks still pending.

Season reports (#143 and #144) passed npm run check and all 742 JavaScript tests. The friends.test.cjs regression checks the 60-day window used by clubs.mts. Follow up with a full season of CPU trades and check the owner review link in game.

Cleanup passed typecheck, formatting, all 18 skill pairs, 614 tests and Electron smoke. The quick release check advanced careers from betas 32–34. A full-size live career passed 31 CPU opening checks. The beta.33 to beta.34 update index and all five changed files verified. See the audit for limits.

No hosted run of the revised workflow or new publication. The installer remains unsigned. [Artwork and data provenance](docs/ASSETS.md) still need review.
