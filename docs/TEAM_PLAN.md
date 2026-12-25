# Team plan: Michael and jsim19

Working paper for the two of us. It stays in this private repository and is not part of the packaged game.

The work is cut into small versions. In each one, both of us open **one pull request**, on different files. When both are merged, the version is closed and the next one starts. There are no dates yet. Fill in the last column as we go.

## Timeline

| Version | Michael | jsim19 | Closed |
| --- | --- | --- | --- |
| **0.1.0** Independent game | Done | | 2026-12-24 |
| **0.1.1** Measure first | Measure lineup ratings and the number of stars over 30 seasons. Find out why stars disappear. Change no rating | Import report: say which players were left out, and why (BL-002, part 1). Click through the installer on your PC | |
| **0.1.2** Right players | Fix the loss of players rated 90+ | Bring in the prospects that were wrongly left out (BL-002, part 2) | |
| **0.1.3** Smaller careers | Put every rating scale in one place, with no change in results | Keep totals for retired players instead of every season line. Saved careers go to format 4 | |
| **0.2.0** New ratings | BL-001: lines at 88+, 84, 80 and 77. New engine version | Test Michael's branch before the merge: labs, an old career, a season played by hand | |
| **0.2.1** Smarter clubs | Clubs use player value in trades and free agency | Prospect comparison and ranked lists on the Scouting page | |
| **0.2.2** Better hockey | Faceoffs, assists, defenders' points, penalties drawn | Clubs give young players and later draft picks a fair chance | |
| **0.3.0** Your office | Finances and owner goals as pages of their own | Inbox and calendar as pages of their own | |

**Version numbers.** The last number goes up for a small step that changes little in how the game plays. The middle number goes up when the game plays differently or gets a new area. Plans after 0.3.0 are in the [roadmap](../ROADMAP.md).

## What each step must show

| Version | Michael | jsim19 |
| --- | --- | --- |
| 0.1.1 | A lab result in `docs/validation` and the cause, written in `docs/SIMULATION_REALISM.md` | Players read = players brought over + players left out, with a reason for each |
| 0.1.2 | The number of 90+ players stays level for 30 seasons | Every valid prospect arrives once, with the right club. A test for each cause found |
| 0.1.3 | The same seed gives the same league as before | An old career opens, its totals are unchanged, and a 50-season save is clearly smaller than 10.3 MB |
| 0.2.0 | All four targets met. Goals, payroll and trades stay in their ranges | A written test report on the pull request, with seeds and problems |
| 0.2.1 | Clubs get no worse, and no buyout spiral in 50 seasons | True ratings of prospects never appear on screen |
| 0.2.2 | Closer to the targets in `docs/SIMULATION_REALISM.md`, with goals unchanged | More regulars from rounds 2 to 7. The figures in `docs/LEAGUE_BEHAVIOUR.md` updated |
| 0.3.0 | Money adds up over 10 seasons | Every message opens what it is about, and Back returns to it |

## Who changes what

The owner may edit the file during that version. Anyone else asks first.

| Version | Michael | jsim19 |
| --- | --- | --- |
| 0.1.1 | `scripts/leaguelab.mjs` | `fromSave.mts`, `importer.mts`, `Start.tsx`, `tests/js/saveBridge.test.cjs` |
| 0.1.2 | `growth.mts`, `create.mts` | The same as in 0.1.1 |
| 0.1.3 | `create.mts`, `growth.mts`, `market.mts`, and the scale in `fromSave.mts` | `storage.mts`, `upgrade.mts`, `types.mts`, `season.mts`, `PlayerPage.tsx`, and other places that read `career` |
| 0.2.0 | Rating code and the engine | No game code |
| 0.2.1 | `clubs.mts`, `market.mts` | `scouting.mts`, `Scouting.tsx` |
| 0.2.2 | `src/renderer/engine/live.mts`, `value.mts` | `clubs.mts`, `growth.mts`, `lines.mts` |
| 0.3.0 | Navigation, `store.ts`, finance rules and page | New inbox and calendar files |

In 0.1.3 both of us come near `market.mts`, because it reads `career` for games played. Michael makes that one change for jsim19.

## How a version works

1. Update `main` and make a branch: `michael/0.1.1-star-count` or `jsim19/0.1.1-import-report`.
2. Open a draft pull request early, so the other can see it. Keep it to one subject.
3. Before asking for review, run `npm run typecheck`, `npm run test:js` and `npm run smoke`.
4. The other one reviews. Merge when CI is green. Nobody merges their own work unread.
5. Put your changelog line in the pull request text. **Do not edit** `CHANGELOG.md`, the version in `package.json` or `DEVELOPMENT_STATUS.md`. That way we never conflict there.
6. When both are merged, Michael updates those files, builds the package, publishes it as a release in this private repository and fills in the timeline.

If one of us is done early, start the next version on a branch, but merge it only after this one is closed. If a step turns out too big, split it and add a version here.

**Never commit** saves, game files, real rosters, photos, logos, credentials or personal paths.

## Prompt for jsim19

Paste this into Codex or Claude Code, opened in a clone of `MichaelMTT/Project-Chayka`.

```text
You are working with jsim19 on Project Chayka, an independent hockey management
game. Your task is jsim19's half of version 0.1.1 and nothing else.

Read first: AGENTS.md, CLAUDE.md, DEVELOPMENT_STATUS.md, docs/TEAM_PLAN.md, and
the skills chayka-project-orientation and chayka-roster-import in .claude/skills.

Setup: Node 22.18 or later. Run npm ci, then npm run typecheck, npm run test:js
and npm run smoke. If something fails before you change anything, stop and tell
jsim19. Make the branch jsim19/0.1.1-import-report from the latest main.

Problem (issue 2, BL-002): prospects are missing after a career is brought over
from an NHL 27 save. rosterFromSave in src/renderer/sim/franchise/fromSave.mts
leaves players out without saying so:
- a position that is not C, LW, RW, LD, RD or G, or no overall
- a club's player with status 0 but no salary or no term
- a player of an NHL club with a status other than 0 or 1
- an unsigned player with a status other than 255
- unsigned players past the best 30 centres, 40 wingers, 40 defenders, 16 goalies
Check this list against the code. It was made by reading, not by testing.

Build:
1. A report of the import: how many players were read, how many were brought
   over as signed, rights or unsigned, and how many were left out for each
   reason. For each player left out, keep name, position, club if known, and
   the reason. Also list likely duplicates by name and birth date, without
   removing any.
2. The numbers must add up: read = brought over + left out.
3. Show it on the start page before the career is created: totals first, then
   a list that can be opened and searched by name.
4. Tests with invented players: one for each reason, one for a duplicate, and
   one for the sum. Extend tests/js/saveBridge.test.cjs.

Do not change which players are brought over. That is version 0.1.2. This step
shows us what to fix. Do not guess why a real player is missing.

Edit only fromSave.mts, importer.mts, Start.tsx, their tests, and new files of
your own. If you need the save reader in python or the pages of the save
companion, stop and ask Michael. Do not edit CHANGELOG.md, DEVELOPMENT_STATUS.md
or the version in package.json.

If jsim19 has a save, run the report on a copy, never on the original. Write
only the totals and reasons in the pull request, no player data. Never commit
saves, real rosters, photos, logos, credentials or personal paths.

Also ask jsim19 to install the game by hand. Project-Chayka-Setup.exe is in
the v0.1.0 release on the repository's Releases page. Open the game from the
Start menu, play a week, close it, open it again and check that the career is
still there. Note the Windows version and anything odd.

Finish: run npm run typecheck, npm run test:js and npm run smoke. Because the
import starts in the save companion, also run npm run build. Push the branch
and open a pull request to main titled "0.1.1: Report players left out of an
import". Say what changed, what you tested and what you could not test, and
include one changelog line. Do not merge it and do not start 0.1.2.
```

For later versions, use the same prompt with the version, task, files and proof from the tables above.
