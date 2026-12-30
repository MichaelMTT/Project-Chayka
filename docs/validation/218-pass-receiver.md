# Actual pass receivers (#218, #169)

0.29.0 follows main d7d1a3c24e24d6ee8f8ee041ee8c2f547a9a3395. Contract 2 stays unchanged. The nine archived 0.25 sources match main after relocating imports, renaming the adapter export and normalizing line endings. Existing recordings keep their original version and event text.

## Reproduction and scope

League 100, first scheduled game, seed 7001. At tick 10247, event 397 originally reported a completed pass from Nathan Fontaine to Reid Strand (p879). Hunter Whitaker (p892) reached the pass first and immediately took the one-timer saved in event 398. The original target was 7.08 feet from the puck.

The engine now passes the actual catching skater to the event writer. A failed attempt still names the intended target. Free feeds and tips keep their existing treatment. Only the text and other ID of completed passes with an alternate receiver change. This also corrects the passing chart's from/to link in passLinks. Team and passer totals stay unchanged. The simulation reads the flight and control state directly. It does not consult the emitted receiver or text. The result digest excludes passes, so digest equality by itself would miss this bug.

## Verification

Run `node --test tests/js/passReceiver.test.cjs` for seeds 7001 and 7002. Set `CHAYKA_PASS_SAMPLE=12` for the full paired check on league 100, schedule indices 0 through 11, seeds 7001 through 7012. Each pair uses identical inputs with the default team tactics.

- Seed 7001 had 16 alternate receivers in 859 completed passes. The corrected pass names Whitaker. The score stayed 6–2.
- Across 12 games, 170 of 9,972 completed passes changed receiver. All matched the skater taking control. There were 3,345 failed passes, 187 interception control calls and eight tips.
- All 494,963 paired frames, state snapshots, random draws during play (515,040), sampled team tactics, player and team stats, and final outcomes matched. Every event matched after restoring only the old receiver ID and text on verified alternate catches. Both sides of the comparison produced 66 total scoreboard goals and 689 shots. This check establishes no gameplay delta in the sample. It is not a calibration study.
- Run `node tests/electron/runtimeMath.cjs`. All eight cases matched Node, Electron main and the bundled renderer after saving and reopening. The 0.29 receiver case returned 6–2 (frame hash prefix `56178c6df041c012`). The historical 0.25 coached case returned 0–4.

The prior eight-calendar 0.25 study at 9297692 measured 60.416 shots and 6.436 goals per game, above the 54–58 and 5.9–6.2 targets. This correction does not address those rates.
