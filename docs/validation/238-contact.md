# Isolated skater corrections after parking the keeper model

Base 484c6e1e. Only explicit test build choices, no production registry change. No real data.
The goalkeeping trial remains isolated on lab/238-reach. No real grades inferred.

Run node scripts/sprintBuild238.mjs --contact, then node scripts/contactCheck238.mjs --games
and node scripts/sprintGate238.mjs --fingerprints-only. Version 0.36.0-lab.contact.1-7a17dbc1c0680699.

- Strength previously affected the weight in close loose-puck races. Move the deviation to
  retention after an actual carrier hit is chosen. Across 1,000 stratified conditional trials
  at 35/50/65, losses were 488/469/450 and 510/491/472 on opposite sides. This checks a
  decision threshold with hit and loose methods stubbed. It does not measure injury or PIM effects.
- Net-front skill previously changed tip probability. Move it to the attacking skater's
  share of pair separation at occupied crease-front contact while a teammate has the puck.
  Raw outward displacement 0.46/0.40/0.34 feet with equal total separation in both orders.
  The controlled fixture isolates contact by disabling the free skate step. It excludes
  cage clipping. No separate change to tip odds, ratings or role scores.
- Four opening games from each generated league 8423202–205. All 16 neutral reports
  equal stock apart from engine metadata, all equal unknown. One-side synthetic low vs high
  reports differed in 16/16 net-front and 4/16 strength. Low arm recorded 425 and 180
  nonzero reads respectively. Report divergence establishes opportunity only. All 33 neutral
  fingerprints matched including command receipts and headless parity. No season calibration.

Optional independent geometry check: rebuild with --lane and pass --lane --games to
contactCheck238.mjs. Version 0.36.0-lab.contact.1-f00d3314ab0339b3. The old first eligible
teammate could be ten feet from the point-shot lane. Require within stick reach along the
puck-to-net segment, choose nearest transverse gap then stable ID. Preserve the original tip
trial draw when only off-lane teammates are present. An earlier prototype skipped that draw
and diverged in 15 games. Final lane arm differed from stock in 3/16 neutral games and matched
unknown in all 16. This changes play independently of skills and must stay separate. Inherited
forced tip transport still cannot demonstrate true puck deflection or defender interception.
Independent read-only review identified no additional mirrored contact blockers. Keep both offline.
