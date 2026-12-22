# BlueLine SimLab | discovery log, 2026-12-22

Scope for all entries unless stated otherwise is PPSA34063 content 01.003.001, Windows Faceoff RC15, BlueLine base e341c9a. Historical captures have matching formats but no independently established executable digest. Evidence labels apply only to the observations described. VERIFIED means directly reproduced, HIGH CONFIDENCE means convergent evidence, INFERRED means a hypothesis and UNKNOWN means insufficient evidence.

## Local reproduction

Run from Companion with the project Python 3.12 environment. Use a complete disposable manual slot and matching Profile0. Keep raw outputs local under ignored trials. No binaries, decoded frames or franchise snapshots belong in Git.

    $hostRoot=Join-Path ([Environment]::GetFolderPath('MyDocuments')) CrossCrease/Faceoff
    $python='.venv/Scripts/python.exe'
    $lab='research/simulation'
    & $python "$lab/inventory.py" $hostRoot
    & $python "$lab/test_lab.py"
    $base=(Get-Item refs/lab-archive/6607f7*/BeAGM11).FullName
    & $python "$lab/compare.py" $base (Get-Item refs/lab-archive/0253c3*/BeAGM0).FullName (Get-Item refs/lab-archive/39d6c8*/BeAGM0).FullName (Get-Item refs/lab-archive/fbbac7*/BeAGM0).FullName
    & $python "$lab/simlab.py" variant $base '{"attribute":"active_offensive_awareness","value":99,"count":1}'

Set $job to the printed simlab directory. Optional players is an array of IDs. Selection uses ascending controlled skater ID and the existing editor's batch guards. Review review.json before running. Restore creates another verified copy for jobs with backup.json. The first experiment predates this manifest.

    & $python "$lab/simlab.py" restore $job
    pwsh -NoProfile -File "$lab/native.ps1" -Checkpoint "$job/treatment/BeAGM11" -Days 2

Run control separately from control/BeAGM11. The runner assumes the default discovered Documents host, English 16:9, py, Pillow, Tesseract, PowerShell 7 and an interactive desktop. It copies RC15 and Profile0, launches the graphical emulator and can leave a window open for inspection. Allow about 1 GB per launch. Never retry an unresolved advance. Inspect actions.log, session.json, screens and manual slots. Run verify_day.py with the previous and new directories. Stop at unexpected prompts. Compare.py (lowercase filename) accepts one baseline and multiple outputs. It reports each case's elapsed analysis time separately from native input-to-save time. Only compare equivalent periods. Decoded data remain sensitive. Descriptive means use scoreboard goals per game per distinct decoded endpoint, including shootout deciders. Endpoint equality alone cannot establish trial independence.

## Architecture, dependencies and function map

VERIFIED by inventory.py, discovery.cjs, trial.ps1 and the live run. The inventory fingerprints tracked sources and enumerates game files, adjacent modules and host builds. The original tree had 137 tracked files. Review focused on the service, adapter, editor, vendor codecs, trial scripts, history, tests and packaging. Unrelated UI and vendor files were inventoried, without a line-by-line audit. package_windows.py copies root scripts and selected folders. Research is outside those paths.

| Component | Evidence and dependency | Interpretation and limits |
|---|---|---|
| Faceoff.exe | Windows x64 PE, export directory size zero, game_path.txt points to installed game | Launcher, bypassed by trial.ps1 using the configured emulator directly |
| builds/rc15/kyty_emulator.exe | x64 PE b27a1250 prefix, import directory 780 bytes, export directory zero, cfgGlobal.json, private input pipe | Host. Logs show graphics, Vulkan, audio configuration, threads and network initialization. Required subset unknown. DLL strings are leads only |
| Installed eboot.bin | 41f09f70 prefix, embedded x86-64 ELF header, 54 declared sections | Game program. Section count does not establish usable symbols |
| Adjacent title folder | 511fd27c prefix, ELF header reports zero sections, fakelib files | Separate artifact. No evidence this is the launched program. Do not transfer addresses |
| Engine.Render.Core2.PlatformPs5.prx, libc.prx, libSceNpCppWebApi.prx | Guest modules under game root or sce_module | INFERRED rendering, runtime and web services by name. No proven sim dependency |
| Data and Patch | 264 CAS, 40 TOC including layout, initfs_Ps5, chunkmanifest, Scripts/BootIni/MemoryInit.ini | Content and startup candidates. Plain CAS search did not locate simengine.brk or simgameskernel.brk. Packaging and resource resolution unknown |
| BlueLine | Electron IPC, Python adapter, vendor NHL27Document, DB08 and LZ4 readers | Reads stored outcomes and computes standings. No native calculation in this path |

VERIFIED string evidence only. Inspect manifest leads and search installed eboot with rg -ao for SimEngine, SIM_SHOOTING_PERCENTAGE, SIM_SHOT_FREQUENCY, Setting_Sim_ShotGeneration and StaffingCoach::GetSkaterGameImpactModifiers. Calendar, Common, Game and Shift data/view labels, a Game job and FatigueStatScale::TimeRestedScalePercents suggest possible boundaries. The earlier adjacent-file registration candidates 422 and 434 remain INFERRED for the installed build. They are unsuitable as offsets or tuning values. No verified native calling convention, function boundary, seed, probability formula or resource loader.

UNKNOWN whether calendar, quick, period, whole game, season, postseason and CPU gameplay share a calculation path. No evidence distinguishes ordered events from aggregate generation. No measured influence yet for ratings versus overall, abilities, chemistry, lineup, goalie, tactics, rest, morale, home ice or difficulty. Player progression, CPU trade/contract decisions, draft and offseason timing remain UNKNOWN. Save fields and job names alone cannot establish causality.

## Native trace and mutation map

VERIFIED in local trial cbb67c0a. Reproduce using the commands above and compare baseline, BeAGM0, BeAGM13 and BeAGM12 in that order. Evidence in startup.log, actions.log, run.log, archived slots and local comparison-ynb19dzl. This is an external trace. No internal call stack was captured.

1. Archived Ottawa November 2 DATA 6607f737. Editor preview selected Claude Giroux offensive awareness 89 to 99. Reported two base changes and one growth change. Export 5d940b53 passed 33 checksums. Thus one requested variable touches multiple stored values.
2. Isolated launch 01:36:26 Toronto. Offline screen, Continue, top, hub 01:37:04. One cross request, hub, league, save, cancel selection, create, saved 01:37:22. Manual BeAGM0 and autosave BeAGM13 matched across every decoded frame. BeAGM12 retained November 2. First runner rejected two outputs. Applied trial.cjs manual 0–11 rule and verified the manual slot separately.
3. November 3 had 299 completed NHL results versus 295 including preseason. New home-away scores by team ID were 25–4 (5–3), 6–7 (3–6), 2–30 (1–6), 12–10 (4–3). Same initialized session advanced again using the scripts directly. BeAGM1 bde896c8 reached November 4 with 11 more results. Adapter read 33 checksums, Giroux 99 and stored overall 85. Requested window close after verification. Ottawa team 20 had yet to play its November 4 game. No measured treatment effect. The corrected multi-day wrapper still needs a clean unattended run.
4. Current trial.cjs allows same-date roster sessions. progress.test.cjs confirms rejection of removed commands. Historical advance.ps1 locks before sending one cross, waits 1700 ms and captures a screen. No date check. Loading, prompt handling, saving and verification are separate. A launch or pipe acknowledgment cannot certify advancement.

VERIFIED positional differences for day one. Frames 0–8 changed. Even the same-date load autosave changed frames 0–7 without changed DB rows. Frame roles here are core 1, players 3 and teams 6. Use detected roles per save.

| DB08 table | Changed row positions | Evidence boundary |
|---|---:|---|
| IGRW | 1 | SbfX changed. franchise.py reads tier 0 type 0 for date |
| qnvy | 0 | Schedule retained. vfEq joins OYPk |
| OYPk | 4 | Occupied count 466 to 470. Keys 466–469, zmTO/kHFP scores, hZcU extra time, CBgE/MHrI shootouts |
| wjrz | 4 | 209 to 213. afAW/fmFo pairs match participants unordered across four paths. vfEq differs from result keys. Meaning UNKNOWN |
| YQjP, MuLx | 8, 32 | Per-team interpretation INFERRED |
| DkWG, FPxk, JUfQ, YQgr, jnbu | 100, 152, 3, 113, 224 | Includes registration and activity structures. Movement can change positions without logical edits |

Row XOR masks cover unmapped bits. Raw-only differences may include preceding table CRCs. Non-DB frames are retained whole with sample offsets. INDEX, DATA and metadata are hashed. NHL27Document reads indexed logical records, outer LZ4 at logical +17 for this profile and inner frames. Header and table CRCs are checked. No external game-result writer. Date and results are necessary for observed readback. A sufficient minimal mutation set remains UNKNOWN.

VERIFIED historical comparison r_rv19d1. Three linked children 0253c3, 39d6c8, fbbac7 retain the same prior results and add 29, 24 and 26 goals across four games. The third includes overtime. These observations show variation. Hidden inputs, prior actions and seed independence are UNKNOWN. Do not pool the live edited branch with them or infer a random distribution.

## Feasibility and SDK boundaries

| Path | Accuracy and integrity | Performance and portability | Maintenance and distribution |
|---|---|---|---|
| Native host | UNKNOWN callable interface, initialization, serialization and global state | No benchmark, platform coupled | Highest integration uncertainty, recheck every build, no guest redistribution |
| Session bridge | VERIFIED native day and native save on this fixture | Graphical Windows session, reusable, prompt and slot limits | OCR and layout sensitive. Local installation required. No headless claim |
| Independent model | UNKNOWN fidelity, no external advance validated | Potentially portable, unbenchmarked | Large calibration and writer burden. Independently authored rules only |

Proposed Python contracts for BlueLine.Simulation v0, design only. Core owns immutable revision, title/build hashes, schema version, controlled club, date, provenance and opaque payload references. Serialization loads and validates. Game, Calendar, Development, Injuries, Transactions, Contracts and Draft would produce proposed changes with event IDs, input revision, seed provenance and unresolved fields. Validation must reject unsupported operations before SaveFranchise. Keep SimulateGame, Day, Until and Season unavailable until each passes round-trip tests. Future server commits require revision checks, idempotency keys, ordered decisions, commissioner audit and rollback snapshots. No multiplayer implementation.

## Validation status and backlog

| Area | Status |
|---|---|
| Native day, results, checksum readback | Two adjacent advances on one fixture |
| Attribute persistence | One player through two advances |
| Independent game, progression, transactions, playoff and season distributions | No validated model |
| Standalone write, in-game reload and subsequent save | Untested |

1. Repeat from clean control and treatment through November 5. Verify deployment and rating, reload manual output in game, inspect stats and save again. Test the corrected wrapper, interruption recovery and cap before scaling. Native batches above 11 days, automated resets and 100–10,000 independent trials are unsupported.
2. Resolve stable row identities, trace wjrz and FPxk, reconcile player and team totals, compare same-day resaves, then isolate scoring and shot settings with matched profile snapshots. Track unknown seeds as null.
3. Randomize treatment order by independent franchise, reserve separate careers for validation, estimate variance before choosing sample size. Report clustered intervals, percentiles, effect sizes and distribution differences for goals, shots, saves, special teams, penalties, ice time, player scoring, standings and injuries. Separate longitudinal growth, trade, contract, draft and playoff cohorts. No accuracy percentage until held-out tests exist.
4. Revisit documented local API discovery, guest symbols and job dependencies. Require successful source backup, load, advance, save, reopen and unrelated-field reconciliation before enabling any external simulation write.
