# Team plan

**jsim19 owns every remaining session and the release pipeline. Michael handles spot bug fixes only.** M and J are permanent issue identifiers. Either prefix can appear on a jsim19 branch. No file is reserved for Michael. This applies to the engine, franchise rules, UI, saves, tooling and releases. Released engines remain frozen.

Read [current status](../DEVELOPMENT_STATUS.md), check open branches and PRs, then look up the assigned ID in [acceptance criteria](SESSION_CRITERIA.md). The [handoff audit](validation/2026-12-28-handoff.md) has evidence and reproduction steps. Use the [live queue](QUEUE.md) and [batch loop](../CONTRIBUTING.md#batch-loop-for-collaborators-and-their-ai). Start with one unblocked item. Preserve the other person's active changes.

## Sessions

| Order | jsim19 work | Exit or dependency |
| --- | --- | --- |
| 1 | M31 merged in #140. Reconcile tester saves (#141), then M33 (#142) | Reuse tester-market and M33 branches. Resolve the Home count and retain the evidence gaps. Measure CI cost on the next planned run. |
| 2 | M53 staff budget, M54 rapid retrades, M51 pick ownership, M24 roster validation | M53 and M54 can proceed while external roster evidence is pending. Verify M51 conditions before enabling affected picks. |
| 3 | M37 planner → M38 club identity → M39 pro scouting → J32 needs integration | Use J26 confidence and audit for hidden ratings. J32 needs the planning and team needs inputs. |
| 4 | M25 affiliates → M47 playing hurt | M25 needs M24 and J25. M47 starts with J34 clearance. J28 builds on promises and talks. |
| 5 | M10 adaptive coaches → M40 delegation → M41 GM careers → J30 history across jobs | Use J22 tactics and J27 authority. Preserve decisions and history across jobs. |
| 6 | M13 durability → M28 wording → M9 abilities → M14 leagues → M15 movement | Track M13 throughout. M28 may ship early as a small fix. Complete roster and affiliate work before foreign leagues. |
| Held | M48 alternate timelines | Needs a design decision. Preserve deterministic copies and replays. |

J24–J30 and J31–J36 are built through beta.36 except for the remaining links to M37–M41. M52 is built. Carry their remaining verification into the dependent work. Avoid duplicate implementations. Use the NHL scoring target in [realism evidence](REALISM_PLAN.md).

## Spot fixes and releases

Michael can take a specific reported defect on a short michael/fix-topic branch. Record reproduction, build, seed, regression coverage and affected files. Check for overlap first. jsim19 keeps the roadmap moving and integrates fixes. Prioritize crashes, damaged careers, update failures and wrong rules. Give new sessions an unused ID after checking main and PRs.

Use one local commit per issue and one focused PR per related batch and [the local checks](../CONTRIBUTING.md). Batch related green merges into a tester beta. Give testers a scenario and record results. Ship urgent fixes separately when needed. Follow the release management skill and coordinate final versions. Assignment does not itself trigger publication.
