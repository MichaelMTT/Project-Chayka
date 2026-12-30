# Team plan

**jsim19 owns every remaining session and the release pipeline. Michael handles spot bug fixes only.** M and J are permanent issue identifiers. Either prefix can appear on a jsim19 branch. No file is reserved for Michael. This applies to the engine, franchise rules, UI, saves, tooling and releases. Released engines remain frozen.

Read [current status](../DEVELOPMENT_STATUS.md), check open branches and PRs, then look up the assigned ID in [acceptance criteria](SESSION_CRITERIA.md). The [handoff audit](validation/2026-12-28-handoff.md) has evidence and reproduction steps. Start with one unblocked item. Preserve the other person's active changes.

## Sessions

| Order | jsim19 work | Exit or dependency |
| --- | --- | --- |
| 1 | [M33 opening contract evidence](https://github.com/MichaelMTT/Project-Chayka/issues/142) | Supplied seed 26 passed. Verify five estimated balances and 263 active deals. Track CI cost under M31 when a beta is next authorized. |
| 2 | M37 planner → M38 club identity → M39 pro scouting → J32 needs integration | M37 is the next feature in the existing roadmap. Use J26 confidence and keep forecasts separate from actual outcomes. |
| 3 | M25 affiliates → M47 playing hurt | M24 and J25 are complete. Reuse affiliate lines and verify recalls, development and playoffs through reload. M47 starts with J34 clearance. J28 builds on promises and talks. |
| 4 | M10 adaptive coaches → M40 delegation → M41 GM careers → J30 history across jobs | Use J22 tactics and J27 authority. Preserve decisions and history across jobs. |
| 5 | M13 durability → M28 wording → M9 abilities → M14 leagues → M15 movement | Track M13 throughout. M28 may ship early as a small fix. Complete roster and affiliate work before foreign leagues. |
| Held | M48 alternate timelines | Needs a design decision. Preserve deterministic copies and replays. |

J24–J30 and J31–J36 are built through beta.36 except for the remaining links to M37–M41. M52 is built. Carry their remaining verification into the dependent work. Avoid duplicate implementations. Use the NHL scoring target in [realism evidence](REALISM_PLAN.md).

## Completed and adjacent work

M53 and M54 are closed under #143 and #144. [M51](validation/M51.md) seeds verified opening picks and records unresolved holds. [M24](validation/M24.md) verifies affiliate depth, strength and creation time. PR #194 reconciled the two schema 12 save formats.

The [tester queue](https://github.com/MichaelMTT/Project-Chayka/issues/205) tracks the December 29 feedback. #195 and #196 are merged. #197 covers automatic shopping of recent acquisitions, with #198–204 covering pick valuation, playoffs, the viewer, trades and lines.

## Spot fixes and releases

Michael can take a specific reported defect on a short michael/fix-topic branch. Record reproduction, build, seed, regression coverage and affected files. Check for overlap first. jsim19 keeps the roadmap moving and integrates fixes. Prioritize crashes, damaged careers, update failures and wrong rules. Give new sessions an unused ID after checking main and PRs.

Use one focused PR per change and [the local checks](../CONTRIBUTING.md). Batch related green merges into a tester beta. Give testers a scenario and record results. Ship urgent fixes separately when needed. Follow the release management skill and coordinate final versions. Assignment does not itself trigger publication.
