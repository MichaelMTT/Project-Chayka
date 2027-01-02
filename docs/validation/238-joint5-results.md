# Joint5 decision — rejected, local research only

Preregistered at 329f9069 on 5e3f2de6. No tuning, no production imports from the
lab, no real roster, no save writes or activation. Claude 0d3a5c19 built as
0.36.0-lab.reach.5-bbae80a788fc6783. Its descriptive panel 9120701–9120956
reproduced the full balance JSON exactly, including the failed one-timer, snap
and screened-close intervals. Both earlier 12-setting training summaries were
checked, not rerun. No first-round mean qualified. Two second-round settings
passed on means alone. Neither met the precision requirement. No use of the
reserved 9121001–9121256 holdout. Reach.4 failed 12 of 17 posture tests, reach.5
passed all. The original 2.34 ft sweep belongs to reach.3. The equivalent test
starts .005 ft outside this shape's actual reach and moves into contact.

## Reproduction

Run node scripts/sprintBuild238.mjs --joint5 to build 0.36.0-lab.joint5-ba1cdc12d142a624.
The old --combined build still returns 0.36.0-lab.combined.1-df6ca9cadf1de069.
The full locked posture stack is here solely to test interactions. Do not adopt
its tuning as a continuity-only correction.

- node scripts/close238/panel.mjs 9132001 9132256 --workers=8 --neutral --posture --json=trials/mixed.json
- node scripts/exposure238.mjs --joint5 --audit then repeat without --audit, then node scripts/exposureSummary238.mjs
- node scripts/jointMatrix238.mjs
- node scripts/close238/cues.mjs with and without --fixed
- node --test scripts/close238/posture.test.mjs tests/js/realism169.test.cjs tests/js/realismSituations169.test.cjs scripts/firstProfile238.test.mjs scripts/linkedSkills238.test.mjs tests/js/viewSkills238.test.cjs tests/js/sprintEvidence238.test.cjs

## Outcomes

1,024 paired synthetic setups in 256 leagues. 12/18 intervals passed. Goals
6.125 to 6.204, shots 58.507 to 57.803, PIM 13.889 to 13.255. Failed differences
in percentage points, paired 95% intervals for league means, on-net denominator.

| Context | Change | Interval | Limit |
| --- | ---: | ---: | ---: |
| One-timer | +1.87 | +1.15 to +2.59 | 2 |
| Snap | −2.69 | −3.64 to −1.73 | 3 |
| Slap | +2.97 | +2.14 to +3.79 | 3 |
| Under 15 feet | +3.19 | +2.18 to +4.18 | 4 |
| Screened inside 25 feet | +8.32 | +6.91 to +9.73 | 8 |
| Rebound | −6.56 | −8.86 to −4.26 | 8 |

Last two compare the same attempts with stock formula expectations, not a
neutralized xG fit. Blocking is excluded from goalie chances. The trial uses
grade-adjusted power for rounded flight ticks but nominal speed for continuous
contact time. Reconcile the two before interpreting power sensitivity.

96 pairs per contrast across 24 leagues. Joint home grades 40 to 60: goals
565 to 623 (+10.27%, fails, paired change/game −0.13 to +1.34), PIM 1284 to
1285 (−2.33 to +2.35 per game). Mixed synthetic cohort vs unknown: PIM 1331 to
1235 (−7.21%, interval −2.93 to +0.93 per game). No proof of equivalence or
resolution of earlier PIM failures. First diagnostic replay counted a neutral
control into 24 mixed baseline rows. Isolated counters, repeated identical seeds,
verified other rows unchanged and reconciled every result against team totals.
Mixed stock entry counters 16618 to 16958, clean crossings 14237 to 14483,
same-team control after two seconds 4472 to 4622. These are different measures.

All 42 IDs matched. Three setups times two directions: 35 match inputs read,
29 changed a report. No report change for wrist/snap/slap accuracy, slap power,
strength and skater composure. Goalie composure lacked a qualifying read in
those games but changed a controlled late cover choice. Six off-ice or benchmark
IDs were inert as required. No unrelated nonzero skill reads. Neutral equals
unknown in 1024/1024 but differs from stock in 3/3 dedicated probes. Never
redirect historic setups. Three isolated archive round trips. 72 tests passed
including visibility/privacy, 17 posture checks and 33 old recordings.

Mirrored 14.69/14.71 ft grids: 165/165 clear, 143/143 screened, and with posture
clamped to .6, 165/165 and 128/128 respectively. Posture is continuous. In the
cue probe clear and outside-lane command times were .10 s, screened .20 s.
At 40 ft mirrored targets elicited opposite commands at .20 even under imposed
occlusion through .30, before .382 s closest approach. The screen is sampled at
release. No dynamic reveal input exists. This is a synthetic counterexample,
not a measured human reaction or a full viewer test. Block, miss and tip are
separate controls. Next resolve the observable cue and flight-time contracts
before any recalibration. Failed gates stop native and full-season work.
