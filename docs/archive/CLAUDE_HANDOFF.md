# Blue Line | Claude takeover for engine 0.3.0 and standalone franchise

Mike wants you to own both the simulation and the interface from here. Implement, test and integrate the work below. Continue beyond the plan. Use the existing Blue Line 2.0.0 presentation and an original hockey match view inspired by accelerated football management sims. A user should be able to start a career without NHL 27 installed, manage a team, watch and influence a complete match, finish a season, save, reload and replay a game.

## Working agreement

- Work in BlueLine-Frontend on local/franchise-interface. The reviewed baseline is 63ce996, including engine 0.2.0 at 896e085. Check git status and history first. Preserve newer work and any queued changes. The old engine ownership split is lifted for this task. No need to wait for another Codex commit or remerge 896e085.
- Keep commits local and scoped by milestone. No push, remote PR, release, master merge, edits to other worktrees, overwriting personal saves or publishing via the updater. Use isolated test profiles and generated teams. Preserve existing companion behaviour.
- Read docs/ENGINE_REQUESTS.md, ENGINE_API.md, INTEGRATION_ISSUES.md, CLAUDE_PROGRESS.md and CODEX_PROGRESS.md. Reconcile the current implementation first. Track all 13 requests with tests and remaining work in the progress docs. After each milestone record commit, test results, next step and any blocker so another session can resume. Continue independent work if blocked.

## 1. Preserve existing careers before changing simulation behaviour

- Before modifying engine logic, capture reproducible 0.2.0 fixtures including a coached game with multiple commands, special teams, OT and a shootout. Store setup, seed, chronological commands, expected report, ordered event digest and sampled frames. Include preview coverage.
- Freeze the 0.2.0 implementation and its behaviour-sensitive imports, including RNG, rules, defaults and adapters. A second name for the current live module will drift. Verify old fixtures after changing the new engine. Keep preview and 0.2.0 available for replays. Make 0.3.0 the default for new fixtures once verified. Keep engine, contract, save and app versions separate.
- Use exact engine ID and version in src/renderer/sim/engine/registry.mts, pool.mts and worker.mts. Workers have independent registries. Test real worker isolation and concurrent mixed jobs in addition to the existing mock. Keep the on-screen engine label accurate. Missing versions must retain results and explain why playback is unavailable.
- Harden reopen in src/renderer/sim/ui/store.ts. New archives should include a versioned deterministic digest of ordered events and report data, excluding wall time and render cadence. Catch same-score divergence. Older archives without a digest must still open with their original engine and available checks. Replays are read-only. Never apply standings, injuries or stats twice.

## 2. Fix hockey logic and career statistics

Start in src/renderer/engine/live.mts and src/renderer/sim/engine/liveEngine.mts. Establish a reproducible baseline first. Claude's 60 generated games averaged 384 giveaways, 384 takeaways and 151 hits combined per game. Initial checks of 10–20 each for giveaways and takeaways and 40–50 hits are provisional. Measure across many seeds. Never cap totals or discard events randomly to meet a target.

- Separate possession transitions from credited turnovers. Distinguish forced steals, unforced errors, rebounds, dumps, clears and loose recoveries. Require meaningful body contact for hits and prevent repeated credits during one collision. Test each case.
- Track the two most recent eligible distinct teammates in the scoring possession. Handle rebounds, deflections, repeated touches, changes of control and stoppages. No self-assists or duplicate assists. Reconcile scoring summaries, box scores, career leaders and replay events. Preserve one shot and one xG credit per attempt across live and preview formats.
- Choose an eligible on-ice centre for each draw with a faceoff-skill fallback. Respect penalties, injuries, line changes and overtime strength.
- Generate named infractions from actual play. Support minors, majors and serious incidents with proportionate, persisted suspensions. Test overlapping penalties, power-play goal expiry, majors surviving goals, period carryover and playoff overtime.
- Generate deterministic injuries in MatchReport.injuries with player, description and days. Honour injuries disabled. Handle removal, replacements, availability, medical reporting, recovery, staff effects and existing roster relief rules. Test save/reload and return dates. Ensure a depleted bench or goalie injury cannot stall play.

## 3. Make the full game watchable

- Use the same seeded simulation for watching, simulating and replaying. Playback speed and highlight selection must never change outcomes. Render continuous skating, defensive coverage, forechecks, breakouts, zone entries, line changes, goalie positioning, passing lanes, puck flight, rebounds, deflections and board battles. Follow real match state. Avoid teleports and scripted goals.
- Vary shot origins using pressure, angle, role, available space and puck movement. Emit shotType for wrist, snap, slap, tip, one-timer and backhand attempts. Show these in the feed, map and shot details. Check rink coordinates and attacking direction visually.
- Supply actual shootout frames from approach through attempt and goalie response. Handle sudden death, winner and final score consistently without inflating skater goals or goalie statistics. At intermission show the completed period at 00:00 until play resumes.
- Provide full match, comprehensive, key and goals-only viewing. Rank events by danger, context, late score pressure and consequences. Routine entries and possession changes should rarely start highlights. Include buildup and aftermath, merge overlapping windows, measure coverage and verify no missed goals or spoilers. Keep tactical prompts accessible during skips.
- Verify pause, speed controls from real time through fast simulation, next highlight, replay, return to live, finish game and postgame review. Keep clock, strength, score, commentary, shots, xG, on-ice players and penalties synchronized. Preserve team colours and legibility at small window sizes. Profile watched games and move simulation off the UI thread if needed, preserving command timing and cancellation.

## 4. Connect coaching and franchise decisions

- Make tactics, matchups, line deployment, special teams, goalie pulls, fatigue, rest between games and chemistry influence decisions visibly. Log accepted changes at simulation time in chronological order. Show when a change takes effect. Test coached watched games against instant results with identical commands.
- Add coach and staff inputs with neutral defaults. Use a versioned contract adapter if contract 2 is needed. Maintain legacy playback and test old saves. Avoid counting trainer or fatigue effects twice. Demonstrate effects across paired seeds.
- Treat the full franchise as the primary standalone path. Preserve the earlier prototype and its separate saves until migration is proven safe. Verify launch, generated career, roster and lineup changes, schedule, sim-to-date, watched games, standings, playoffs, offseason, next season and reload without game files. Maintain optional imports independently.
- After match and career stability, address the remaining franchise gaps in separate commits covering salary retention, arbitration, offer sheets, conditional picks and affiliate scheduling. Include AI behaviour, transactions, cap accounting, calendar transitions and save migration tests for each applicable feature.

## 5. Verify and deliver

1. Run npm run test:engine, npm run test:match, npm run test:js, npm run typecheck and npm run build. Baseline was 128 passing JS tests. Run Python regressions with the project's configured environment where applicable. Keep existing assertions meaningful.
2. Extend scripts/simlab.mjs to support reproducible batches if needed. Run at least 10,000 games across varied teams and strengths plus multiple complete franchise seasons with evolving rosters. Save aggregate results, seed ranges, timings and failing seeds. Compare goals, shots, xG, save percentage, special teams, faceoffs, hits, turnovers, assists, penalties, injuries, OT, shootouts, player distributions, standings and highlight coverage against baseline. Report outliers and assumptions. Check for hangs, NaNs, invalid lineups, duplicate credits, drift and season rollover failures.
3. Verify the same setup and commands yield matching events and reports across direct, worker, watched, accelerated and replay paths. Test old live, preview, new live, missing version and altered same-score recordings. Exercise a local packaged build with isolated saves. Visually inspect live play, coaching, intermissions, shootouts, highlights and replays. Capture evidence locally. Distinguish actual checks from unrun checks.
4. Update the engine API, integration issues, verification notes and progress log. Give Mike a concise summary with local commit IDs, launch instructions, measured before/after results and remaining gaps. Do not claim simulation parity from passing tests alone. Leave everything local.
