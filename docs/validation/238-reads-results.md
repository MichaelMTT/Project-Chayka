# Seven decision and workload checks, offline only

Protocol 1131c5af. Build with `node scripts/sprintBuild238.mjs --reads`, then run
`node scripts/readsCheck238.mjs` and `node scripts/readsPanel238.mjs`.
Trial 0.36.0-lab.reads.1-901cbbd2fd6da15d includes the contact trial, excludes the
optional tip lane and rejected goalie resolution. No stock registry or real data change.

## Matched drills

At fixed broad input 75, grades 35 to 65 worked in both orientations.

- Offensive support separation 3.2 to 6.8 ft, weak-side mark distance 9.8 to 6.2 ft,
  projected rush gap 4.96 to 3.04 ft. These are desired targets before smoothing and skating.
- Pass error 3.17 to 2.43 ft and 54 to 70 completions per 100 scripted attempts.
  Cuts 229 to 287 and 534 to 592 per 1,000 fixed rolls. Free and out-of-reach cuts stayed zero.
- Moving outlet miss 5.40 to 2.60 ft at the nominal receiving plane. The high-grade
  receiver collected the sliding puck in the drill, the low-grade one did not.
- Equal lateral work (500 steps at 8 ft/s) cost 7.05 to 5.54 modeled units, with rest decay.
  This private load changes lateral reset acceleration during possession. It does not
  edit broad energy, tracking, shot conversion or lateral top speed.

At grade 50, varying broad inputs 60 to 90 left the spot, outlet geometry and workload
probes unchanged. Passing still moved 54 to 70 and cuts rose by 120 per 1,000. Legacy
defence has roughly twice the tested interception influence. These probes condition on
a selected action and cannot exclude other upstream broad influences.

## Generated game panel

32 setups, eight seeds. All neutral and unknown game results matched stock apart from
the version label. Each arm changed only one home-side skill from 40 to 60. Play diverges,
so counts below are descriptive and repeated ticks are correlated.

- Support targets gained 1.06 ft on average on 19,119 high-grade adjustments versus
  losing 1.11 ft on 21,022 low-grade ones. Weak-side gaps shrank 0.92 ft on 3,798
  versus growing 0.92 ft on 4,225. Rush targets averaged 4.64 vs 3.36 ft (338/352).
- Mean lead error fell 1.175 to 0.973 ft. Resolved completions 13,042/17,538 to
  13,259/17,687. Pre-deadline disruptions 1,329/3,708 to 1,396/3,599.
- Constant-velocity receiver projection with free puck drag improved from 2.24 to
  1.90 ft nearest approach. First team possession within 20 ticks was 289/489 vs
  256/434 (intended teammate 258 vs 228). Whistles, overwritten releases and unresolved
  pucks remain in denominators. No evidence of improved team retention.
- Comparing each on-duty push against a copy at identical starting state and neutral
  grip found 661/151,073 and 589/151,453 changed velocity steps. Mean signed change in
  velocity-step magnitude among changed steps was about −0.0027 and +0.0027 ft/s.
  The first diagnostic included bench movement and undercounted partial demand. Discard it.
  Endurance direction is supported, practical effect is tiny.

Independent QA replayed all 33 historical fingerprints. The focused privacy, profile,
transport and historic test batch passed 52 tests. No native adoption or season-balance
claim. Keep outlet, endurance and broad rating dominance under review. Keep goalie v3
frozen. Future goalie work should inspect close wrist/snap trajectories and vertical reach
at arrival with matched geometry before any new calibration. Primary assists remain an
outcome benchmark. No second Leader bonus.
