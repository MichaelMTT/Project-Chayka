# Team plan

This is the authoritative work queue. Read [current status](../DEVELOPMENT_STATUS.md) and look up only your ID in [acceptance criteria](SESSION_CRITERIA.md). Check open PRs before starting. Preserve work already in progress.

## Sessions

Pause new features for repository cleanup. M31 covers Actions usage. Compare actual runner time at the next planned tester release. Keep releases manual.

- Michael next resumes M33 on the existing contract audit branch. Then M51 → M24 → M37 → M38 → M39 → M25 → M47 → M10 → M40 → M41 → M13. Measure performance throughout. Follow with M28, M9, M14 and M15. M48 needs a decision.
- jsim19 has J31 → J26 → J27 → J32 → J24 → J28 → J29 → J30. J25, J33 and J34 are built. Confirm individual status against merged work before picking a task.
- M25 depends on M24. M47 uses J34. M28 follows J18. M14 precedes M15. Tune scoring against the NHL. See [realism evidence](REALISM_PLAN.md).

Fix regressions in the session that caused them. Prioritize crashes, lost saves and wrong rules. For a new issue, check main and open PRs for the next free owner ID, add reproduction and acceptance details to SESSION_CRITERIA.md and place the ID here.

## Whose files

Only the owner changes a file. If you need something in a file of the other one, leave it out of the session and write it down as a session for them.

| Owner | Files in `src/renderer` |
| --- | --- |
| Michael | `engine/`, `sim/engine/`, `sim/match/`, and in `sim/franchise`: `art`, `localRatings`, `create`, `lines`, `clubs`, `market`, `negotiate`, `restricted`, `lift`, `office`, `world` |
| jsim19 | In `sim/franchise`: `abilities`, `growth`, `form`, `morale`, `condition`, `scouting`, `totals`, `subjects`, `agenda`, `staff`, `draftClass`, `scenarios`, `eras`. The pages Home, Scouting, Draft, Staff, Inbox, Calendar |
| Both, small changes only | `season`, `scale`, `types`, `core`, `storage`, `upgrade`, `sim.css`. Add lines, do not rearrange |

In `scale.mts` jsim19 owns `growth`, `draft`, `classMix`, `prospect` and `gifts`. Michael owns the rest. The draft class itself is made in `create.mts`. In J6 and J9 jsim19 may change `makeClass` there.

## Publishing, and being ahead or behind

One focused branch and PR per change. Follow [Contributing](../CONTRIBUTING.md). Merge after green checks. Batch related merged changes into a tester beta when there is a specific scenario to test. A critical fix can ship separately. Coordinate final releases with the other contributor. Release instructions live in the chayka-release-management skill.
