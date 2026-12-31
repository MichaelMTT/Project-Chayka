# Development status

## Local compact leagues check

The supplied career test in `tests/electron/realLeagues.cjs` now checks all 12 local skater and goalie tables after Continue at 1024 x 768 and 125% zoom. It also checks the OHL standings at 940 x 640. These passed with disposable profiles. Long names wrap in `src/renderer/sim/game.css`. Rerun the check on the integrated build with the optional league pack disabled, then test the expanded view separately. No release or save migration is part of this change.

## 1.0.0 stable milestone

The integration combines the UI overhaul at 0210f08 with main at 25cdd93. The UI checkpoint at 441df39 passed 1,158 JavaScript tests. Native disposable profiles covered navigation, GM selection, trading and drafting, waiver review, coaching, ownership, in-game breaks, recorded overtime and shootout games, shot filters, save and reload. The compact owner panel now scrolls when its contents exceed the available height.

The stable package uses generated content and licensed dependencies. No legacy picture or roster archive is needed. The upgrade check in `packaging/verify-upgrade.mjs` runs the previous tag’s updater with a disposable runtime and the candidate ZIP. It checks version selection, file reuse and staged startup. It does not exercise a tester’s actual GitHub sign-in or change their Start menu shortcut.

The [roadmap](ROADMAP.md) tracks the remaining work. Continue seasonal and keyboard coverage, including the previously reported keyboardSummer, draftShortlist, liveLines and abilityUI harness failures. A full physical screen-reader pass and every career state at every width remain unverified. See [known issues](KNOWN_ISSUES.md) and the [team plan](docs/TEAM_PLAN.md). Preserve frozen engines and pre-update career exports.
