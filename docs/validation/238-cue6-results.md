# First visible puck cue — offline rejection

Protocol 73988974, parent 42031609. Build with node scripts/sprintBuild238.mjs --cue6
(0.36.0-lab.cue6-3caf5c5c0802b265). Original --joint5 still builds
0.36.0-lab.joint5-ba1cdc12d142a624. No tuning. No activation.

## Controlled observations

Run node --test scripts/close238/sight.test.mjs scripts/close238/posture.test.mjs.
Both nets, paired opposite one-timer targets. In direct 0.1 s calls to the keeper
and flight methods, first different movement at 60 ft came at 0.1 s clear or
outside lane, 0.2 s after a flash cleared at 0.1 s, and 0.4 s for a 0.3 s reveal.
At 40 ft that last reveal left no time to steer. At 14.69 and 14.71 ft the
clear cue allowed movement at 0.1 s and the flash did not. A forced moving mask
through arrival permitted passive central contact and edge goals without steering.
A changed private destination after observation did not change the steering probe.
Physical blocks, tips and misses remain separate. These are method probes, not
a viewer or full decision-cadence timing test. The original screen tag remains
a comparison stratum. Visibility uses a simplified planar lane and first visible
velocity, not measured human perception. The explicit cue sweep had a worst
0.002 share change per 0.02 ft. The moving-keeper fixture initially failed
when an attempt hand-built midflight acquired its first cue only after measuring
reach. The fixture now supplies a clear release snapshot before measuring
the first miss. Its required later save and behind-net expectations are unchanged.

## Fresh paired panel

Run node scripts/close238/panel.mjs 9142001 9142256 --neutral --posture --workers=10 --json=trials/cue6.json.
Four games per generated league, 256 paired leagues. Six of 18 checks failed.
Intervals below are paired 95%, in percentage points except goals per game.

| Failed gate | Stock to candidate or difference | Interval | Limit ± |
|---|---|---|---|
| Goals | 5.9736 to 6.8506 | +0.656 to +1.098 | 0.30 |
| Saves | 90.03% to 88.45% | −1.941 to −1.207 | 1 |
| One-timer conversion | 13.00% to 16.48% | +2.778 to +4.189 | 2 |
| Slap conversion | 4.70% to 9.71% | +4.132 to +5.897 | 3 |
| Screen inside 25 ft vs same-shot stock formula | +7.69 | +6.139 to +9.235 | 8 |
| Rebound vs same-shot stock formula | −6.20 | −8.324 to −4.085 | 8 |

Rebounds had 252 pairs with denominators. Shots 58.307 to 57.974, PIM 13.962
to 13.475 and snap conversion 11.80% to 10.61% passed. Missing and neutral
agreed in 1,024/1,024 games within the candidate. Missing alone yielded 7.06
goals per game. This does not isolate the effect of visibility vs other changes.

Stock 121,860 releases comprised 27,553 blocked, 34,343 occupied-net misses,
437 empty and 59,527 occupied on target (5,938 goals). Candidate 121,495
comprised 27,187, 34,662, 474 and 59,172 (6,822 goals). Candidate one-timers
20,410 occupied on target from 41,224 releases, slap 5,982 of 12,663, tips
234 of 588 (overlapping subset). Conversion gates use league-level conditional
outcomes, not pooled all-release ratios.

## Stress and evidence

Run node scripts/exposure238.mjs --cue6 --audit, then without --audit, then
node scripts/exposureSummary238.mjs. Seeds 9143001–24, 96 pairs per contrast.
Joint 40 to 60 goals 649 to 665 and PIM 1,253 to 1,347 (+7.50%, paired game
difference interval −0.693 to +2.651). Missing to mixed goals 678 to 679 and
PIM 1,211 to 1,282 (+5.86%, −1.071 to +2.550). Point screens within 10%.
Intervals do not establish equivalence or erase earlier failures. Mixed stock
entry counter 16,849 to 16,934, legal crossings 14,351 to 14,449, retained at
two seconds 4,499 to 4,470.

Run node scripts/jointMatrix238.mjs --cue6. Seeds 9144001–3, 42 keys,
36 match reads, 31 changed single-key game reports. Wrist, snap and slap
accuracy, strength and skater composure read without changing those reports.
Goalie composure had two reads and one changed report. A late pressured
cover opportunity at 16.5 ft changed play-on to whistle with higher composure,
unlike the second-period control. Six off-ice/benchmark keys do not drive match
outcomes. Three archive round trips. Zero of three missing-input candidate games
matched stock trajectories. Keep old games on their original version.

Do not proceed to native or season acceptance. Retain all previous rejections.
Independent review added a moving-start challenge. Both nets retained identical nonzero slides until the 0.3 s reveal plus reaction, diverging at 0.4 s. Focused suite 80/80, expanded sight suite 9/9 (81 distinct).
