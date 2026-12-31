# Team plan

**December 30 priority override: replay and match simulation realism (#218) is Michael's exclusive Codex workstream until he redirects it.** Claude takes the UI and the rest of Michael’s tester queue; jsim19 continues his already assigned work and picks up additional non-overlapping tasks as coordinated. M and J remain permanent issue identifiers. No agent may silently take another contributor's active scope. Released engines remain frozen.

Read [current status](../DEVELOPMENT_STATUS.md), check open branches and PRs, then look up the assigned ID in [acceptance criteria](SESSION_CRITERIA.md). The [handoff audit](validation/2026-12-28-handoff.md) has evidence and reproduction steps. Start with one unblocked item. Preserve the other person's active changes.

## Current priority and ownership

- **Codex / Michael's operator — P1 [#218 replay realism](https://github.com/MichaelMTT/Project-Chayka/issues/218):** use each verified allowance reset for this scope, not unrelated bug fixes, UI redesign, or packaging. Run a single bounded local Astra Medium session at a time; preserve at least 10% of the five-hour allowance and stop at a saveable point if the next turn could cross that reserve. Resume only after actual replenishment. The previous general spot-fix automation remains paused.
- **Claude / Michael — UI first:** complete the active unpublished `michael/ui-rework` branch, reconcile #200 with the already merged event cards and held #216 center-ice change; #201 championship/MVP and #202 trade layout are locally implemented or partial, not closed. Claude can take remaining non-engine tester items in [#205](https://github.com/MichaelMTT/Project-Chayka/issues/205), coordinating with jsim19. Preserve published assets and the shared efficiency rules.
- **jsim19 — assigned roadmap and other agreed tasks:** #214 M37 is currently his active planner PR; continue assigned roster, franchise, finance, staff and other non-overlapping work. Coordinate issues/files before starting; do not take #218 engine decisions or replay internals while Codex owns them. Release through the existing verified workflow only when explicitly coordinated.
- **Overlap rules:** Codex owns simulation decisions, engine registry/versioning, recorded events and motion semantics and associated regression checks for #218. Claude owns renderer presentation; agree the recording contract before changing playback UI. #199's late/OT penalty research is in #217, not implemented; defer its gameplay adjustment until coordinated with the replay version sequence. #203/204 underlying lineup strategy and position rules affect the engine, so coordinate their interfaces before implementing. Do not merge concurrent changes blindly, edit another worktree, or disturb frozen versions.

### Replay implementation sequence

1. Carrier possession during live substitutions: #219 merged in engine 0.18.0, no carrier losses across 3,096 measured outgoing slots; 787 tests passed.
2. Context-aware clear-lane rush: #220 merged in 0.19.0, backward decisions reduced from 17/35 to 7/29; 794 tests passed and 256-game scoring/shot sample within project goals. Remaining slot overshoot and legitimate pass distinctions need investigation. Engines 0.17.0 and 0.18.0 archived. Neither fix is in beta.39.
3. Legal, visually continuous bench substitutions: test actual skater counts, bench approach/distance, active/departing/entering states, handling at stoppages and during play; avoid phantom extra players, instant replacements across the ice or possession discontinuities. Preserve fatigue and tactical choices. Prioritize deterministic repro cases over cosmetic patches.
4. Broader offensive and defensive movement and tactic effects: realistic breakaways, rush support and entries/exits, forecheck, neutral-zone structure, defensive coverage, line matching, special teams and coach decisions. Ground the model in official rules and primary coaching resources with paired-seed measurements and actual recording evidence.
5. Validate full native live games, regulation/OT/shootouts, saved/reopened and frozen-engine recordings, multiple viewing sizes, legal team counts and event/score consistency, scoring/shots/PP/PK ranges, and performance. Resolve or explicitly isolate #169 cross-runtime disagreement. Keep #218 open until acceptance is verified; no new release merely because a PR merged.

Read [audit evidence](validation/218-replay-realism.md) and [solo rush validation](validation/218-solo-rush.md) first. Share concise checkpoints with the other contributors rather than broad competing edits. For the stable milestone and current coverage see [development status](../DEVELOPMENT_STATUS.md).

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

The [tester queue](https://github.com/MichaelMTT/Project-Chayka/issues/205) tracks the December 29 feedback. #195–198 are closed and released in beta.39. The stable integration includes the UI overhaul. See [open work](../ROADMAP.md) for remaining gaps. Verify actual acceptance and integration before closure.

## Spot fixes and releases

Use short isolated branches. Record reproduction, build, seed, regression coverage and affected files. The replay priority override above applies to Codex; other contributors coordinate non-overlapping spot fixes and roadmap work. Prioritize crashes, damaged careers, update failures and wrong rules within assigned scopes. Give new sessions an unused ID after checking main and PRs.

Use one focused PR per change and [the local checks](../CONTRIBUTING.md). Batch related green merges into a tester beta. Give testers a scenario and record results. Ship urgent fixes separately when needed. Follow the release management skill and coordinate final versions. Assignment does not itself trigger publication.
