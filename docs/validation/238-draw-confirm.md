# One confirmation of 64b1cf14, no engine edits

Use the exact 0.36.0-lab.draw204-9c1b65ecd851b8d9 route. Prior scoring
CI lower bound -0.29990805 stays on record. No pooling, optional stopping,
seed exclusions, new tuning, synthetic athlete substitutions or restarts
for unfavorable results. Fresh generated 8-club leagues 9351001–9352024
inclusive, four opening games each. Keep first game as drawn. For games
2–4 cycle four entry and neutral-zone systems with paired opposing sides
and alternating forechecks, identical in all arms. No forced scoring styles.
This tests aggregate behavior under varied tactics, not per-system calibration.

Require all 18 existing panel limits (two-sided paired 95% intervals, 1024
league clusters), both order checks and exact neutral vs unknown in all
4096 setups. No new interpretation of blocked or abandoned attempts.
Failure stops registration and PR. Success permits only isolated candidate review.
No approval for production, package or release.

node scripts/sprintBuild238.mjs --draw204
node scripts/close238/panel.mjs 9351001 9352024 --confirm204 --neutral --posture --workers=12 --target=1024 --json=trials/confirm.json

## Fixed result

All 18 gates passed, both ordering checks passed. Columns show stock,
ungraded candidate and fictional profiles, then paired change from stock
and the league-clustered 95% interval. This does not supersede the first run.
The engine source and typed vector hash remain unchanged.

~~~
0.36.0-lab.draw204-9c1b65ecd851b8d9 4096 games; neutral equals no grades in 4096
pass goals     5.95 6.00 5.85 | -0.10 [-0.21, 0.00] limit 0.3
pass shots     58.39 58.13 58.03 | -0.35 [-0.71, 0.01] limit 3
pass pim       13.44 13.26 13.19 | -0.25 [-0.52, 0.03] limit 1.5
pass saves     0.9009 0.8996 0.9022 | 0.0013 [-0.0004, 0.0030] limit 0.01
pass onTarget  0.6361 0.6316 0.6300 | -0.0061 [-0.0083, -0.0039] limit 0.03
pass wrist     0.0789 0.0700 0.0662 | -0.0126 [-0.0151, -0.0102] limit 0.02
pass oneTimer  0.1313 0.1453 0.1451 | 0.0137 [0.0104, 0.0171] limit 0.02
pass snap      0.1105 0.1022 0.1004 | -0.0100 [-0.0150, -0.0051] limit 0.03
pass slap      0.0476 0.0691 0.0612 | 0.0137 [0.0095, 0.0179] limit 0.03
pass close     0.1327 0.1398 0.1319 | -0.0008 [-0.0053, 0.0038] limit 0.03
pass band0     0.1563 0.1743 0.1757 | 0.0194 [0.0142, 0.0246] limit 0.04
pass band1     0.1290 0.1480 0.1425 | 0.0135 [0.0093, 0.0178] limit 0.04
pass band2     0.0966 0.0736 0.0714 | -0.0252 [-0.0284, -0.0221] limit 0.04
pass band3     0.0523 0.0520 0.0498 | -0.0025 [-0.0046, -0.0003] limit 0.04
pass closeSnap 0.1304 0.1414 0.1371 | 0.0067 [-0.0008, 0.0142] limit 0.05
pass closeWrist 0.1342 0.1389 0.1283 | -0.0059 [-0.0118, -0.0001] limit 0.04
pass hidden    0.0000 0.0593 0.0636 | 0.0636 [0.0568, 0.0705] limit 0.08
pass rebounds  0.0000 -0.0556 -0.0578 | -0.0578 [-0.0689, -0.0468] limit 0.08
     slot      0.1645 0.1603 0.1586 | -0.0060 [-0.0105, -0.0015]
     other     0.0802 0.0826 0.0800 | -0.0001 [-0.0019, 0.0016]
     rebound   0.99 1.15 1.15 | 0.15 [0.11, 0.20]
     hits      33.83 33.94 33.88 | 0.05 [-0.20, 0.30]
     attempts  118.73 118.76 118.92 | 0.19 [-0.31, 0.69]
closest gates hidden 0.88 rebounds 0.86 oneTimer 0.85 wrist 0.75 band2 0.71
qualifies true bands within 0.04 true every mean inside true
order { slot: true, bands: true } largest miss / limit 0.80 goals above the pads 0.78
~~~

## Review scope and compatibility

This is an opt-in research graph. Use Node with TypeScript stripping. Build
with the draw flag above, then run node scripts/checkDraw238.mjs. The
build-local registry requires the exact preview version and contract. It
never registers an active engine. Stock retains the original 0.35.0 default.
For a separate disposable renderer run node scripts/buildCareer238.mjs
--draw204 --orders-qa then electron scripts/nativeOrders238.cjs.

The early sprintGate238 --fingerprints-only asserts a stronger condition
that a prospective engine reproduces stock play. It still fails on the first
fixture. All 33 prospective outputs differ from stock, including no-grade
games because positioning, reach and draw selection have changed. Do not
use this build to play a 0.35.0 tape. The independent draw check replays
all 33 historical fixtures on stock against their original hashes. All 33
passed. Separately the lab matched missing vs neutral full-game digests
and watched vs headless reports after excluding routine passes.

For this exact candidate the analytics adapter uses alternating ends and
the recorded 0.12 on-net goalie danger cutoff. Across 3,594 attempts all
had release coordinates and 1,817 qualified for labels. High-danger counts
matched goalie sheets. Dump releases count immediately and legal carry
and flying pass crossings count as controlled entries even if lost.
Neither is a possession-retention metric. Other preview IDs remain unsupported.
Native command, archive and restart tests passed both sequences at 1024x768
and 1920x1080. Analytics assertions ran on recorded events, not pixel tests.

See 238-draw-ledger.md for evidence and limits. The confirmatory panel used
no private inputs. Earlier calendar results include the roster assistant
change from draft #396. A scripts-only review against main excludes that
production fix and does not certify a new uninterrupted season. No activation,
release or claim of calibrated real player skills is requested.
