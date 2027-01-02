# Private transport rehearsal for #238 and #371

This test-only build uses blue-line-live 0.36.0-lab.transport.1 with **zero
enabled interventions**. Its job is to catch dropped or changed inputs before
trying a different hockey model. All input values are synthetic. The existing
0.35.0 wrapper, engine, contract, dependency graph and registry stay unchanged.
The source pin is checked before building the Electron fixture or starting the
calendar. Preserve a separately importable complete 0.35.0 implementation before
ever switching the default. A dependency pin detects drift but cannot restore
missing source.

## Reproduce

- Run node --test tests/js/transport238.test.cjs tests/js/realism169.test.cjs tests/js/realismSituations169.test.cjs tests/js/replay.test.cjs.
- Run node scripts/transportRun238.mjs with the path to a trusted clean v1.0.4
  checkout to include the historical arm. Without that argument the run covers
  only fresh and synthetic schema-17 saves. The command creates a temporary
  profile and local bundles. It neither reads nor writes installed careers.
- Run node scripts/transportSeason238.mjs for the short paired calendars or
  add --full for a 32-club generated season. These run the live match result
  engine inside weekly calendar advances. No fast engine or edited results.

## Boundaries

The dedicated lab worker validates the full input and returns a receipt for
the structured clone. Vector v2 uses roster IDs, role checks and explicit
unknown or fictional-prior labels. The neutral recipe validates these inputs,
then sends only ordinary setup fields to stock. No new skill effect is implied.
The production game record uses recordWatched. A separate replay archive
binds setup, ordered commands, roster vector, recipe, score, engine and report
digest. The checksum detects accidental mismatch, not intentional forgery.
The reader requires recipe 1 for candidate digests. Original archives are
delegated unchanged to their original verifier, including its legacy handling
of recordings without a known digest. The replay adapter closes over a private
snapshot and supplies MatchController with the ordinary setup. The browser
worker is dedicated to this rehearsal. No global engine selection is changed.

In a disposable Electron renderer the test creates fresh, synthetic previous
schema and optionally historical careers. It uses the real league store, web
worker transport, archive store, controller and rink. After a new process opens
the same profile it verifies control recordings, restores the candidate result
and seeks forward and backward. It does not automate the installed app shell,
test an actual user's save, or audit every roster, trade and scout surface.

## Gates

1. Zero changes to historical frame/event hashes and any accepted command.
   Require exact report identity for neutral calendars except engine metadata.
   Stop on any missing game, wrong team or duplicate identity, stale player,
   illegal lineup, dropped command or unsupported metadata. Preserve calendar
   stops and keep the same assistant policy. Report interventions separately.
2. Hold every intervention in the 42-skill inventory in 238-integration-gates.md.
   The 15 experimental vector reads and four separate movement probes are not
   approved. For shot families require labeled release observations and separate
   speed/placement checks. For passing and defence require opportunity-level
   checks and independent scoring, contact and penalty controls. For goalies
   require actual route, rebound or handling opportunities and workload context.
   For skating require entry, tactic, contact, fatigue and shot equivalence.
   The four observation channels need independent, exposure-adjusted validation.
   The 15 blocked skills need defensible evidence and a distinct operative
   mechanism. Keep the four off-ice traits out of direct game modifiers.
3. Before testing any nonzero arm, predeclare a new holdout and per-opportunity
   direction, effect size and calibration source. Compare at least four independent
   32-club league pairs with mirrored deployment and separate injury and special
   teams controls. Proposed engineering stop limits for unrelated channels are
   paired 95% intervals wholly within 0.25 goals, 2 shots, 8 entries, 2 hits and
   1 minor penalty per 60 minutes, and 1 percentage point in save rate or
   possession. These are proposed drift budgets, not empirical NHL targets.
   Require zero replay or legality failures, P95 simulation cost within 10%
   and total save growth including recorded games within 5% at equal retention.
   An inconclusive interval does not pass. No retuning on the same holdout.
4. Pending before activation are privacy testing across the full application,
   crash recovery across career and game writes, historical executable upgrades,
   a maintained archive source snapshot, native season monitoring, exhibitions,
   rollover and next camp. The synthetic panel ends at Draft. It does not cover
   offseason or represent multiple years. Any later registration needs review.

## Measured rehearsal

Two eight-club pairs with seeds 2387101 and 2387102 produced 514 matched
reports. Only the first needed an assistant action, once in each arm. Two
32-club pairs (2387221 and 2387222) reached June 16 and Draft without an
assistant action. All 2,657 and 2,666 headless reports respectively matched
after removing engine metadata. The first used unknown vectors. The second
used stable synthetic skater priors and unknown goalie samples. The workload
includes affiliates and playoffs. The first pair used the #392 base, the
second included the #393 preview and the offline clock tests. The later
compact UI fixes were covered by focused tests and the native rehearsal.

Use --retained for the second pair and --codec for the size-only repeat.
At equal retention, 188 archive keys matched, five sampled replays per arm.
League plus recordings measured 8,408,519 stock and 9,257,867 raw lab bytes
in UTF-8 JSON, above budget (+10.10%). A separate size-only repeat compared
all 188 restored recordings byte for byte to the uncompressed JSON, including
the original checksum. Compressing only the snapshot gave 8,577,388 bytes
(+2.01%). This is a single-vector workload, not an IndexedDB disk estimate
or evidence of acceptable overhead for a fully populated skill set. Timing
was confounded by concurrent runs. No speed conclusion. The compact native
adapter passed three restart fixtures and twelve rink seeks. The previous
schema case is synthetic. The v1.0.4 case uses a generated game from that
tag and verifies it again after the new recording.
