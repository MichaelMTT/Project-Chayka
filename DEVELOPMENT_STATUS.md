# Development status

## Shootout trial, parked (#238, #169)

Review branch on d23113bc. A shootout decided by aim and keeper movement passes its order, accounting and replay tests but failed its balance gates, so it is not registered and no app file changed. The report also shows that draw204 ignores broad goaltending in open play. Code is in `scripts/shootout238`. Next: settle the goaltending gap, then a keeper model for a lone attack under a new protocol. See [results](docs/validation/238-shootout-results.md). No Electron or Windows check was run.

## JSIM · Hockey World (#271)

The presentation branch follows v1.0.4 at a5a9cb4. Main navigation and search open the existing catalogue. Favorites are local preferences, and game details read the same game records as the standings. Built-in NCAA and NCAA D3 retain their roster and scouting pages. No league management, eligibility, simulation or career schema changes.

PR #305 adds direct links from watchlists, pro scouting and player profiles. Returning to a table now restores focus after the destination mounts. Grouping, player type and scroll position survive team and player visits. Directory Back previously reset 64 pixels to zero. A delayed Schedule callback stole standings focus on cycle 13. The history guard passed the forced delayed-frame regression and 15 repeated cycles. Both final Windows smoke runs passed all 13 steps with the same five-second deadline.

Run tests/electron/worldDepth.cjs with the private package directory. It uses a disposable copy, replaces only the smoke driver, and advances separate Full and Results only careers through the existing engine. All 14 SHL standings rows and 12 latest scores matched in both modes. Both the current and v1.0.1 careers passed six resolutions and 125% at 1024×768. See [validation and captures](docs/validation/271/README.md). For tests/electron/worldHub.cjs set WORLD_APP to the package resources/app folder and WORLD_CAREER to an optional disposable career JSON. World Juniors retains the existing six-team format. No new box scores or tournament stages.

Player transactions (#287) and managed-club trade trees (#298) are integrated. #288 still needs core agreement on durable CPU trade and protected-pick identities.

## Fictional draft portraits

On the isolated prospect branch, new draft classes store a face version and reuse the existing GM studio. Players without the marker keep the previous appearance rules. Scout rankings and mock drafts request visible thumbnails. Pro scouting uses the same real-photo fallback as the player card.

The Electron checks in `tests/electron/prospectFaces.cjs` and `tests/electron/proScouting.cjs` passed on disposable careers. Four generated prospects opened from Scout rankings. One retained its silhouette after reload and in two signed roster snapshots. A complete trade playthrough remains untested. The card renders at 720 × 480 with alpha. No new art pack or weights.

Alternating eight-club runs against 2f511c5 (seeds 4102–4117, four quick-engine weeks each) matched after excluding the new marker, including RNG. The first class of 80 added 1,360 uncompressed JSON bytes. After two warmup pairs, creation medians were 5.15 and 5.10 ms, weekly medians 23.75 and 22.85 ms. These timings exclude rendering and are too short to establish a speed gain. Review hairline quality against the original art reference before a wider rollout.

## Hockey World (branch feat/hockey-world, from local/api-sports-2026 at 2f511c5)

League → Hockey World replaces Other leagues. `franchise/hockeyWorld.mts` is the read-only adapter. `ui/world.tsx` has the shared parts. The pages are `HockeyWorld` (directory and routing), `WorldLeague`, `WorldClub`, `WorldPerson` and `DraftedProspects`. `LocalWorld.tsx` keeps the edition warning and source notes. NHL and AHL open their own pages. No provider, importer or engine change.

The Database step of a new career (`ui/DatabasePicker.tsx`, rules in `franchise/database.mts`) chooses the outside leagues and their depth. It is saved in the optional `League.database`: league ids with `full` or `results`. Without it every league is loaded, so older careers are unchanged and the field requires no further migration beyond the integrated preseason and AHL schema 18. `checkLeague` refuses a damaged one. `hockeyWorld.catalogue` applies it, so it filters what is shown and never changes a result. Manage leagues in the directory edits it in a running career. Scenarios and careers without an art folder skip the step.

Checked with `tests/js/hockeyWorld.test.cjs` and `tests/electron/hockeyWorld.cjs` (parts navigation, layout, prospects, database), `tests/js/database.test.cjs`, plus the four older league tests, which now use the new pages. Sizes: 1024×768 to 1920×1080 and 100 to 125% zoom.

Known gaps: single-game scores of the generated prospect leagues are not saved, so only their schedule is shown. Real careers do not track where unsigned picks play. NHL affiliations of outside clubs are not in the data. A physical screen reader was not tried.

## Local compact leagues check

The supplied career test in `tests/electron/realLeagues.cjs` now checks all 12 local skater and goalie tables after Continue at 1024 x 768 and 125% zoom. It also checks the OHL standings at 940 x 640. These passed with disposable profiles. Long names wrap in `src/renderer/sim/game.css`. Rerun the check on the integrated build with the optional league pack disabled, then test the expanded view separately. No release or save migration is part of this change.

## 1.0.0 stable milestone

The integration combines the UI overhaul at 0210f08 with main at 25cdd93. The UI checkpoint at 441df39 passed 1,158 JavaScript tests. Native disposable profiles covered navigation, GM selection, trading and drafting, waiver review, coaching, ownership, in-game breaks, recorded overtime and shootout games, shot filters, save and reload. The compact owner panel now scrolls when its contents exceed the available height.

The stable package uses generated content and licensed dependencies. No legacy picture or roster archive is needed. The upgrade check in `packaging/verify-upgrade.mjs` runs the previous tag’s updater with a disposable runtime and the candidate ZIP. It checks version selection, file reuse and staged startup. It does not exercise a tester’s actual GitHub sign-in or change their Start menu shortcut.

The [roadmap](ROADMAP.md) tracks the remaining work. Continue seasonal and keyboard coverage, including the previously reported keyboardSummer, draftShortlist, liveLines and abilityUI harness failures. A full physical screen-reader pass and every career state at every width remain unverified. See [known issues](KNOWN_ISSUES.md) and the [team plan](docs/TEAM_PLAN.md). Preserve frozen engines and pre-update career exports.
