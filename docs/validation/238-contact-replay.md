# Offline contact and replay audit (#238, #371)

Revisit the original synthetic 24 matchups (six league seeds, four tactical pairings per seed).
Use Node with TypeScript stripping enabled, UTF-8 output and fresh filenames.
Run node scripts/deviationPanel238.mjs to capture panel.jsonl from stdout.
Run node scripts/contactAudit238.mjs panel.jsonl contact.jsonl once (appends),
then node scripts/contactSummary238.mjs contact.jsonl. Substitute --returns for
contact.jsonl in the audit command to reproduce the five release checks.

The observer matched 168/168 original hashes. This is a diagnostic reuse of the same
sample. Each row below compares a single home-skater property to unchanged movement.
Values are paired changes per 60 game minutes, with approximate 95% half-widths for
total hits and shots based on six league means and t(5). No multiple-test correction.
Stock means were 31.74 hits, 55.47 shots, 116.19 attempts.

| Probe             |        Hits | Carrier | After release | Loose |       Shots | Attempts |
| ----------------- | ----------: | ------: | ------------: | ----: | ----------: | -------: |
| Speed low         | +3.40 ±5.13 |   +1.52 |         +1.84 | +0.04 | +0.76 ±3.82 |    +0.18 |
| Speed high        | +2.87 ±4.47 |   +2.11 |         +1.06 | −0.30 | +2.68 ±4.52 |    +2.29 |
| Acceleration low  | +4.01 ±6.98 |   +2.61 |         +1.58 | −0.18 | +0.24 ±3.49 |    −1.33 |
| Acceleration high | +3.76 ±3.77 |   +2.72 |         +1.38 | −0.34 | +2.72 ±2.90 |    +2.97 |
| Agility low       | +1.33 ±5.65 |   +1.87 |         −0.28 | −0.26 | +4.17 ±1.95 |    +2.78 |
| Agility high      | +0.78 ±3.25 |   +0.37 |         +0.54 | −0.14 | +1.41 ±4.08 |    +1.08 |

Both acceleration directions increased mean carrier and follow-through contact.
Challenge calls and active release windows are opportunity proxies only. Lower agility
changed shot choice by −0.048 ±0.460 percentage points but on-net share by
+2.516 ±1.381 points. Attempt composition and downstream game divergence remain
confounded. Keep all arms offline. No tuning or balance acceptance from this sample.

## Separate clock findings

All five differences were penalty returns between ice-time sampling and shot release,
4v5 to 5v5 from the returning team's perspective. Preserve both timestamps.
Seed/tick pairs were 561000/39716, 561002/38607, 561003/33148, 561014/17730,
561022/9127. Separately, seed 512039 in the positioning probe stops for a penalty,
drops the puck at zero and charges one negative-clock tick before period end.
Keep legacy receipts and sheet credit. Exclude this draw and tick from fitting.
A future fix must retain the penalty and end the period without the restart.

## Experimental recording

0.36.0-lab.deviation.1 pins the lab scripts and stores the setup, command tape
and explicit synthetic player probes. One probe per skater. Movement preserves
the original speed and grip inputs at neutral, stick checking starts from the
player's effective curve, and endurance changes only on-ice drain by ±5% on legal ticks.
No inferred athlete measurements. Compare an in-memory run with reconstruction
from JSON including workload, movement and the report. Neither the native viewer
nor the production registry loads this envelope. Career and season balance remain open.
