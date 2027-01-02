# Cue7 rejected • lab only

Protocol d306333a, frozen build 36d62559, parent 5aaa7169. Preserve cue6 and all
previous rejections. No stock changes, real player observations or published data.

## Training diagnosis

Build with node scripts/sprintBuild238.mjs --cue6 or --cue7 then run
node scripts/close238/deficit.mjs. Same 128 generated training games.
Expected counts below are rounded sums of conditional stock game probabilities,
not observed real conversion. Changes to outcomes alter subsequent possessions.

Cue6 had 3,439 blocks, 4,439 misses, 41 empty-net releases and 7,371 occupied
shots on goal (856 goals vs 737 expected). Clear 507/4,853 vs 514 expected,
partial 156/1,603 vs 145, initially masked then visible 190/904 vs 77, still
masked 3/11 vs 1. Persistent total blindness was rare. Among the 190 late-reveal
goals, 130 become reachable with release-time sight on the same keeper path.
That diagnostic is not permitted behavior. A separate perfect-read comparison
recovers 45 of 73 slap goals. These counterfactuals overlap.

Cue7 preserves the first observable cue. Time after recognition limits opening
the stance and only surplus time after a full stretch corrects some read error.
The fully correctable training trial overshot (621 goals vs 750 expected).
The bounded training fit yielded 685 goals vs 741 expected. Missing visibility
still matters (118/878 goals after reveal vs 73 expected), but clear shots now
undershoot (422/4,817 vs 519). Full stretch time 154/3,978 vs 286, short window
338/2,161 vs 286, no reaction left 193/1,190 vs 170. Compact 201/1,232 vs 176,
transition 330/2,184 vs 286, open 154/3,913 vs 279. Slot 247/1,755 vs 293,
rebounds 28/164 vs 35, inside 15 ft 226/1,278 vs 207.

**Structural limit.** At the sampled interception planes on the actual paths,
141/685 goals were beyond even a deliberately generous union of full compact
body coverage and full limb extension with existing grades. Of these 97 were
high (at least 3.3 ft at minimum residual), only 3 low (under 1.1 ft).
31/226 near goals were outside that envelope. In contrast, zeroing read error
alone recovered only 22 near goals. The distance-based transition and the
vertical reach geometry leave disparate time budgets and coverage. A global
reaction adjustment cannot pull back those unreachable paths. Height is
conditioned on the encounter, and the stock comparator lacks vertical placement.
This is not an estimate of true NHL high-shot conversion or a unique causal
decomposition. No further fitting or holdout reuse.

## Acceptance

Run node scripts/close238/panel.mjs 9272001 9272256 --neutral --posture --workers=10 --json=trials/cue7.json.
256 paired leagues, 1,024 games per arm, neutral identical to missing 1,024 times
within the candidate. No equivalence to stock trajectories. Both ordering checks
passed. Stock releases 121,827 = 27,246 blocks + 34,203 occupied misses + 477
empty + 59,901 occupied on target (5,907 goals). Profile 121,125 = 27,067 +
34,672 + 481 + 58,905 (5,638 goals). Conditional conversion uses paired
league means. Hidden and rebounds compare against the same-shot stock formula.

Run node scripts/exposure238.mjs --cue7 --audit then without --audit, followed by
node scripts/exposureSummary238.mjs --cue7. Audit 16, then 96 pairs per contrast.
All 10% point screens passed. Joint PIM 1,225 to 1,336 (+9.06%, per-game paired
interval −0.472 to +2.785). Mixed 1,293 to 1,386 (+7.19%, −0.912 to +2.850).
Mixed entry counter 16,689 to 16,615, crossings 14,287 to 14,193, retained
4,462 to 4,492. No equivalence claim. Focused tests 81/81 including visibility,
posture, stock recordings and evidence privacy. No native or season run.

**16/18 passed.** Two intervals exceeded the limits despite acceptable means.
All rates below are fractions. Differences use paired 95% intervals.

| Metric | Stock | Profile | Difference | Low | High | Limit ± | Pairs | Passed |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| goals | 5.94434 | 5.70898 | -0.23535 | -0.43719 | -0.03351 | 0.3 | 256 | False |
| shots | 58.67285 | 57.72754 | -0.94531 | -1.71213 | -0.17849 | 3 | 256 | True |
| pim | 13.80469 | 13.28418 | -0.52051 | -1.09260 | 0.05159 | 1.5 | 256 | True |
| saves | 0.90134 | 0.90421 | 0.00287 | -0.00039 | 0.00613 | 0.01 | 256 | True |
| onTarget | 0.63651 | 0.62931 | -0.00720 | -0.01118 | -0.00322 | 0.03 | 256 | True |
| wrist | 0.07792 | 0.06990 | -0.00802 | -0.01247 | -0.00358 | 0.02 | 256 | True |
| oneTimer | 0.13085 | 0.13297 | 0.00212 | -0.00454 | 0.00879 | 0.02 | 256 | True |
| snap | 0.10966 | 0.09769 | -0.01197 | -0.02164 | -0.00230 | 0.03 | 256 | True |
| slap | 0.05096 | 0.06839 | 0.01743 | 0.00873 | 0.02613 | 0.03 | 256 | True |
| close | 0.13736 | 0.13374 | -0.00363 | -0.01178 | 0.00453 | 0.03 | 256 | True |
| band0 | 0.15395 | 0.18936 | 0.03541 | 0.02492 | 0.04590 | 0.04 | 256 | False |
| band1 | 0.13448 | 0.12609 | -0.00839 | -0.01634 | -0.00044 | 0.04 | 256 | True |
| band2 | 0.09429 | 0.06147 | -0.03282 | -0.03870 | -0.02694 | 0.04 | 256 | True |
| band3 | 0.05052 | 0.05608 | 0.00556 | 0.00117 | 0.00996 | 0.04 | 256 | True |
| closeSnap | 0.13595 | 0.13695 | 0.00100 | -0.01383 | 0.01582 | 0.05 | 256 | True |
| closeWrist | 0.13829 | 0.13159 | -0.00671 | -0.01757 | 0.00416 | 0.04 | 256 | True |
| hidden | 0.00000 | 0.05218 | 0.05218 | 0.03818 | 0.06619 | 0.08 | 256 | True |
| rebounds | 0.00000 | -0.05061 | -0.05061 | -0.07706 | -0.02416 | 0.08 | 253 | True |
