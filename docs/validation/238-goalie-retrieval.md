# Goalie retrieval and candidate gates

Local synthetic branch only. Version 0.36.0-lab.skills.4. The previous experimental
reader and replay revision remain pinned at b2d6c023544e100262906fdb16a68af8563ff3ef.
Do not relabel old recordings. No registry, player data, career or production changes.

## Single decision

The engine checks for a goalie within reach after neither side has a skater on the
loose puck. Preserve its pulled-goalie and icing guards. Restrict the intervention
to clearly behind the goal line, within ten feet of the middle and on a legal tick.
Use the existing slow or fast control roll once. Hypothetical grade 75 is neutral.
Grades 60 and 90 multiply that probability by 0.85 and 1.15 for sensitivity only.
Unknown uses the unchanged roll. Keep the outlet vector, goalie energy, shot odds
and rebound behavior independent. Neither save percentage nor the new role score
supplies this input.

Run node scripts/goalieControlPanel238.mjs | node scripts/goalieControlSummary238.mjs.
The report lists total, paired mean difference and approximate 95% half-width from
six league means (t with five degrees of freedom). Four tactic pairs per league,
seed 745100 through 745123. Only the home goalies receive probes. The sample unit
is the matchup, clustered by generated league. A retrieval can take several ticks.
Do not fit a binomial interval treating checks as independent dump-ins.

| Input  | Successful checks / reachable ticks | Local roll changes | Total goals | Attempts | Penalties |
| ------ | ----------------------------------: | -----------------: | ----------: | -------: | --------: |
| Legacy |                          205 / 2208 |                  0 |         159 |     2940 |       147 |
| Low    |                          183 / 2194 |                 32 |         175 |     2983 |       139 |
| High   |                          214 / 2082 |                 30 |         159 |     2928 |       158 |

The counterfactual roll comparison uses the exact same random variate at that
opportunity. Later game states can diverge. Paired game goals shifted +0.67 ±0.93
and 0.00 ±1.53 respectively. Attempts shifted +1.79 ±6.67 and −0.50 ±7.82.
Penalties shifted −0.33 ±1.45 and +0.46 ±0.80. One seeded setup per arm was
also reconstructed from the private envelope. This is insufficient to establish
balanced play. No grade, thresholds or effects have been fitted to these games.

## Activation checklist

1. Keep the clock-only branch separate. Confirm the penalty is assessed once,
   no zero-clock draw, no extra ice time, next-period strength, delayed penalties,
   goals at the horn, final, playoff and OT transitions in the future reader.
2. Keep stock replay pinned. Pass all 33 baseline fingerprints, real-time commands
   and receipts. Verify an unknown vector and a neutral vector against stock
   on every fixture. Validate version dispatch, setup and vector persistence and
   rejection of incompatible recordings across application restart.
3. Count actual skill use. This vector accepts 12 skater and three goalie channels.
   The separate deviation recorder probes speed, acceleration, agility and skater
   expenditure. Faceoff winner selection remains a separate experiment. None of
   these counts certifies calibration. Keep movement/contact, checking, passing
   and new retrieval probes offline. Independent tests must rule out double use
   through abilities, fatigue, role fit and category scores.
4. With fresh held-out seeds and declared margins, evaluate identifiable retrieval
   episodes, possession retained through first outlet and opposing chances, by
   speed, pressure, team and strength. Include mirrored away assignments,
   pulled goalies, special teams, overtime and contrasting tactics. Require
   adequate precision for shot, goal, contact, fatigue and penalty effects.
5. Test native experimental playback against the saved and directly watched
   match at the same tick. Check scrubbing, commands and both historical and
   candidate versions. Test hidden-grade perturbations through visible ranges,
   sorting and trades. A puck-moving fit requires disclosed outlet, handling,
   positioning and tracking. Partial evidence can leave a category or fit unknown.
6. Run an uninterrupted full live-engine season with agreed outcome and runtime
   bounds, then separate save/reopen and upgrade checks before any default change.
   Require independent review and explicit release authorization.
