# Development status

December 29, 2026. **jsim19 owns the remaining sessions and releases. Michael is available for spot fixes.** Start with the [queue](docs/TEAM_PLAN.md). Use the [audit](docs/validation/2026-12-28-handoff.md) for reproduction, branch integration and update checks.

## Next for jsim19

1. Integrate michael/repository-cleanup through a PR. Reconciled with beta.36 on 90bfa1b. See [jsim19’s playtest and checks](https://github.com/MichaelMTT/Project-Chayka/blob/90bfa1b/DEVELOPMENT_STATUS.md).
2. Integrate michael/M33-contract-audit at 1b917f8 separately. Keep this handoff when resolving status. The other trial conflict was in finishLeague in create.mts. Preserve the M33 early exit and the buffered clamp for generated starts.
3. Fix Home's expiring count before promoting M33. On supplied seed 26 the trial merge counted 33 signed extensions across 22 clubs as expiring. The contract evidence still has five estimated balances and 263 active deals to cross-check. M53 and M54 are next if external evidence blocks progress.

## Checked

M28 updates the Full game playback label and four game messages. The wording and stored playback key have regression coverage. The Electron viewer showed the label at 1024×768, 1280×720 and 1440×900, and restored viewer preferences after restart. The local display did not allow a 1920×1080 viewport. M33 integration remains next in the roadmap.

Season reports (#143 and #144) passed npm run check and all 742 JavaScript tests. The friends.test.cjs regression checks the 60-day window used by clubs.mts. Follow up with a full season of CPU trades and check the owner review link in game.

Cleanup passed typecheck, formatting, all 18 skill pairs, 614 tests and Electron smoke. The quick release check advanced careers from betas 32–34. A full-size live career passed 31 CPU opening checks. The beta.33 to beta.34 update index and all five changed files verified. See the audit for limits.

No hosted run of the revised workflow or new publication. The installer remains unsigned. [Artwork and data provenance](docs/ASSETS.md) still need review.
