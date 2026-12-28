# Development status

December 28, 2026. Latest published version observed locally was 0.5.4-beta.34. Main includes M46 and the optional Codex roles. [Team plan](docs/TEAM_PLAN.md) owns priorities and file assignments.

## Repository cleanup

Branch michael/repository-cleanup starts at d82ba06. The cleanup covers contributor guidance, CI, formatting and draft pick availability. The installer remains unsigned. Artwork and data still need [provenance review](docs/ASSETS.md). No hosted build or release during cleanup.

## Work in progress

M33 is on michael/M33-contract-audit at 1b917f8. Keep its save changes and updated roster skill on that branch until integration. The audit restored 89 charges and added 40 extensions. Five club balances are estimates and 263 active deals need source checks. Reconcile formatting in create.mts and market.mts when integrating. Run npm run check and the supplied audit there.

[Previous validation and outstanding measurements](https://github.com/MichaelMTT/Project-Chayka/blob/d82ba06/DEVELOPMENT_STATUS.md) include ratings, draft depth, historical starts and long careers. See [validation reports](docs/validation/) for measurements.

Local checks passed on the cleanup branch. TypeScript, formatting, 18 skill pairs, 614 JS tests and Electron smoke passed. The seven formatted stylesheets produced the same minified CSS after normalizing spaces around commas and arithmetic. The live and frozen engines are unchanged. Verify runner time and both packaged builds on the next authorized release.
