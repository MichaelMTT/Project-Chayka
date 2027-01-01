# Situation replays for #169

Run `node --test tests/js/realism169.test.cjs tests/js/realismSituations169.test.cjs`.
The second audit contributes 19 synthetic whole-game fingerprints from 18 distinct setups.
The two runs of the same setup on seed 8089 differ by a coach tape. Ten setup variants
change ratings, line depth or tactics on one fictional roster pair. This is a selected
regression sample. It cannot estimate league-wide frequency or real-player skill.

The reader applies each stored recipe to the #351 base lineup and checks the setup hash,
selected clock, observations, event excerpt, final score and whole-game digest. The digest
covers frame times and clocks, periods, carrier, on-ice IDs, puck x/y, motion bytes, events
and score. It does not hash every field. The headless report must match watched play after
excluding routine passes. Both command tapes are also sent live, including a timeout and
tactical change at the same instant. Check receipt time, status, application timing and
order before comparing the game digest. Preserve all 33 recordings on 0.35.0.

## Independent checks and next-version acceptance

1. **Goal-line crossings (S2).** At seed 8040, tick 40705, the loose puck crosses x=89 ft
   at ice level. The next frame is x=89.55, y=1.43, with play still running and no goal.
   Test complete front crossings at both nets for loose pucks, dumps and deflections.
   Reject partial, high, wide and rear crossings. Check exactly one goal, correct credit,
   whistle and restart. Test this before changing any shooting weights.
2. **Manual pulls (S10).** Seed 8085 ties after a manual pull and leaves the net empty
   for all 167.3 seconds of overtime. Check the goalie returns for the opening OT draw
   unless explicitly pulled again. Preserve valid in-period tactical commands.
3. **Decisions (S1, S3–6, S9).** Compare matched possession opportunities by score,
   clock, pressure, strength, fatigue and support. Include uncontested and closing lanes,
   the cost of a blocked long attempt, delayed calls and clear versus pressured OT entries.
   Track ensuing possession, chances and goals. Do not require a particular shot or dump.
   For rushes, match defenders' starting gaps before drawing conclusions about skating.
4. **Shootouts (S7–8).** The holding and interference examples show ordinary penalties.
   Remaining time alone does not establish NHL ineligibility. The
   [Flyers' NHL rules explanation](https://www.nhl.com/flyers/news/a-wild-ending-to-the-keystone-state-rivalry-what-just-happened)
   distinguishes minor and major penalties from misconduct exclusions. Check the applicable
   competition rules before changing selection. Test shooter order separately from
   approach, release, goalie response and scoring. Six attempts are no calibration sample.

A disposable Electron run reconstructed seeds 8040, 8025, 8089 (coached), 8085 and 8105
from archives. It compared every reconstructed frame, event and report with watched output,
then checked the rendered on-ice names and numbers for 51 timeline positions per game.
The OT sample for 8085 was taken three seconds into running OT. This checks the actual
development renderer, without claiming pixel-level puck tracking or packaged-platform parity.
Retain these historical outcomes under their original version even if a future engine
passes the separate acceptance checks above.
