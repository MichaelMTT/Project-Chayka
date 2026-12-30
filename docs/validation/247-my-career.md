# My Career and GM profiles (#247)

## Launch and identity

Create a GM on the main menu, choose an existing profile or play as a guest. The name, portrait and display age belong to the profile. Each new franchise receives a snapshot. A menu selection or profile removal cannot rewrite an existing job. Imported careers do not silently add people to the local profile list.

New jobs bypass beCoach entirely. Generated employees keep their contracts, ratings and deterministic role specialities. Head and assistant coaches teach different groups of skaters, goalie coaches specialize by age, scouts by position and trainers by area of care. See [specialities](../../src/renderer/sim/franchise/specialities.mts). A legacy GM retains the original head coaching appointment and player-development effect. No staff contract is reconstructed. Future job changes require dated club tenures before attributing records across jobs.

## What counts

- Regular-season W, L, overtime losses or ties and points percentage use the saved rules. Playoff results, championships, finals, league leads and recorded club awards are separate. Incomplete seasons contribute known games but cannot set a season record. Best and worst rank completed seasons by points percentage relative to the same year's league average, then win rate. This accommodates short schedules and different overtime rules. Missing brackets and standings leave gaps.
- Best development compares consecutive recorded camp overalls with scouting history at both ends. The saved season line must credit at least half a full club or affiliate schedule. Single-season lines cannot reconstruct individual games before a midseason trade. This is observed change, without a claim that the GM caused it.
- Biggest draft miss compares the highest documented post-draft camp overall with the lower end of a non-low-confidence draft-day projection. It requires a known age of at least 24, six years since selection, current club membership and three recent consecutive completed schedules with substantial use (75% of games for skaters or 40% for goalies), subject to injury exclusions. This needs actual saved checkpoints. Absence of an injury flag is limited evidence. No latent potential or inferred pre-save career is used.
- Select a GM, club, era or career to narrow the record. Player links open the current saved profile. When the save is missing, the retained summary has no live link. No composite score.

## Local storage

The existing menu already loads save slots. My Career opens on demand. A new slot gets a UUID suffix independent of simulation randomness. Scout observations still use the original deterministic identifier. Each save updates one summary atomically in a separate key range in the existing backups store. The index keeps an opaque profile ID and hockey results, without a copy of GM names or portraits. Names shown by the GM selector come from surviving careers. No cloud service or telemetry.

One ID means one timeline. Restore and reimport replace that timeline, discarding later evidence. Independently started careers with equal settings remain distinct. Older saves with identical seed and start year can share an ID. They cannot be reliably separated. Backfill uses recoverable history only. Deleting a career retains its record. Forget and Reset remove the relevant history and suppress backfill until a later save, without deleting careers or backups. If every save for a GM is deleted, that record remains in the overall totals without a named profile selector.

## Design references

[OOTP manager history](https://manuals.ootpdevelopments.com/index.php?man=ootp23&page=manager_history) informed the season ledger. [HLM 26 career mode](https://hockeylegacymanager.com/hlm26-feature-reveal-career-mode/) and [HLM 27](https://hockeylegacymanager.com/features/whats-new-hlm27/) informed long-running franchise and draft highlights. [Football Manager's timeline](https://www.footballmanager.com/features/dynamic-manager-timeline) and [manager creation](https://www.footballmanager.com/the-dugout/creating-your-manager-fm26) informed linking a local identity to specific saved events. Chayka uses its own evidence thresholds and separates the GM from the bench staff.

## Reproduction

Run the careerMetrics, gmProfiles, backups, plans, portrait, scoutViews, specialities and staffMarket Node suites. After a game build use the installed Electron binary with `tests/electron/myCareer.cjs` and separately `tests/electron/careerIndex.cjs --smoke`. Both use temporary profiles. Checks cover native creation and reload, legacy role retention, individual and bulk history removal, rollback, duplicate IDs and interrupted writes.
