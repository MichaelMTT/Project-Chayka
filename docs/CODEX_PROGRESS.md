# Engine progress for frontend review

Local engine branch local/simulation-engine, based on the same v2 match-centre commit as local/franchise-interface. No release or remote changes.

- npm run test:engine covers deterministic score and event replay, frame identity, command validation, changed tactics, goalie accounting, opening commands and regular/playoff overtime.
- npm run simlab -- 100 generates 100 original two-club test setups. Initial 100-seed run averaged 6.25 combined goals excluding shootout deciders, 56.82 shots, 85.56 attempts, 5.89 minor penalties and 0.95 power-play goals. 84 regulation, 5 OT and 11 shootout finishes. Synthetic smoke data only. No claim of league calibration.
- node scripts/check-engine-interface.mjs reads the sibling BlueLine-Frontend worktree and registers liveEngine in memory. It creates a 32-club, 1,312-fixture season, samples at least one game per club and compares a tracked match to the instant report. It never modifies the frontend checkout.
- Read docs/ENGINE_API.md for integration, supported tactics and limitations. Match Centre still uses its existing engine until the branches and frontend registry are integrated.

## v0.2.0 validation

Contract v1 is unchanged. Replays from 0.1.0 must retain that engine version. The live registry was exercised in memory only. No frontend files changed.

- npm run simlab -- 1200 4 ran 1,200 synthetic games. Mean combined goals 6.167, shots 58.486, xG 6.141, power-play opportunities 5.967 and conversion 21.82%.
- node scripts/check-engine-season.mjs ../BlueLine-Frontend 777 ran 1,312 fixtures, with combined means of 6.248 goals, 62.426 shots and 18.54% PP conversion.
- Repeat with seed 818 for the second league. All 1,312 fixtures finished, averaging 6.476 goals, 61.589 shots and 19.02% PP conversion.
- Each league run uses static opening rosters and tactics. The script checks total goals excluding shootout deciders, shots, attempts and xG against player ledgers. These are independent matches and do not test transaction, injury or season progression. Formation splits include roster effects.
- Reference for comparison: https://www.hockey-reference.com/leagues/stats.html (2023-24 per-team goals 3.08, shots 30.1, power-play conversion 20.96%). The varied leagues are still high on shots and low on PP conversion. Additional independent validation is needed for special teams, OT and player distributions.
- 114 JS tests passed, frontend registry cross-check and production build passed. Rules include approximate offside, icing, goalie covers, delayed calls, overlapping minors and automatic third-period adjustments. See ENGINE_API.md for boundaries.
