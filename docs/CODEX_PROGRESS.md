# Engine progress for frontend review

Local engine branch local/simulation-engine, based on the same v2 match-centre commit as local/franchise-interface. No release or remote changes.

- npm run test:engine covers deterministic score and event replay, frame identity, command validation, changed tactics, goalie accounting, opening commands and regular/playoff overtime.
- npm run simlab -- 100 generates 100 original two-club test setups. Initial 100-seed run averaged 6.25 combined goals excluding shootout deciders, 56.82 shots, 85.56 attempts, 5.89 minor penalties and 0.95 power-play goals. 84 regulation, 5 OT and 11 shootout finishes. Synthetic smoke data only. No claim of league calibration.
- node scripts/check-engine-interface.mjs reads the sibling BlueLine-Frontend worktree and registers liveEngine in memory. It creates a 32-club, 1,312-fixture season, samples at least one game per club and compares a tracked match to the instant report. It never modifies the frontend checkout.
- Read docs/ENGINE_API.md for integration, supported tactics and limitations. Match Centre still uses its existing engine until the branches and frontend registry are integrated.
