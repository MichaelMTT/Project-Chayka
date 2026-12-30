# Portrait studio validation (#222)

30 December 2026. Isolated UI branch from 79fa9e5. The first commit, 257fd45, snapshots 15 modified and 38 new files, byte-compared before staging. The first working studio is 1e71c07. This pass changes the front-facing view and photo audit. There are no replay, frozen engine or match-renderer changes.

## Schema 15 integration on 674d314

`astra/222-portrait-ahl` applies only the creator diff from 79fa9e5 to 310fb91 on the tested #228 merge. The original portrait branch remains at 310fb91. The existing AHL upgrade, schedule, history and stats code and engine stay unchanged. Storage checks both the affiliate and the optional coach, and accepts older saves without portrait flags. Imported players whose birthday was estimated cannot use that estimate to claim a photo. Exports omit that unknown date. For older imported saves with no real-person markers, exact photos still work and unidentified players keep generic fallbacks.

- Opened a schema 14 supplied career made with the original 310fb91 modules in the new reader. Its 608 scheduled affiliate games remained intact. A fresh schema 15 league has 1,152. Both used seed 1, preserved RNG through reload, produced the same 729 NHL and 672 affiliate photo links and preserved the 344 generated looks on reload. This pass reused the earlier file verification and read the roster tables only.
- Additional tests migrate a coach and edited AHL lines with a legacy overtime result, file a new game, edit the coach and reload without changing AHL totals. They also exercise an imported affiliate, missing DOB, international photo overrides and generated draft prospects.
- An isolated Electron 45.8.2 profile used the supplied folder via the production art protocol. Started in Boston, switched to Providence and back, edited the coach from Front office, saved, reloaded and verified the new head and typed name. All 21 photo elements on the AHL lines screen loaded. That count includes the highlighted player again. Missing photos kept club crests. The 1440x900 editor returned its first bitmap in 2,257 ms and reopened the preset grid in 4.1 ms with no additional worker requests. No photos or screenshots are redistributed in this tree.
- Run `npm run check`, `npm run test:js` and `npm run smoke` for the complete gate. The smoke flow checks the creator, affiliate switch, independent lines and tactics, season advancement and save/reopen.

## Combined check with Social on 72c6507

The existing schema 15 reader opened a supplied career produced by 72c6507 with the same state and random seed. New supplied careers had the same data after excluding the added identity markers, which cost 17,676 JSON characters on seed 229. A synthetic 800-player table tested `--source --out` with one valid photo, one conflicting identity, one unsafe path, one damaged file, one missing file and 795 unnamed entries. The aggregate export omitted player names, dates and image paths, refused to overwrite the first report and preserved source bytes and modification times.

The 1440x900 desktop run used New career, Boston, Providence, the staff editor, manual save and Continue. All 21 AHL photo elements decoded. The changed preset survived reload. The first editor worker request returned in 1,562 ms. Reopening the grid took 3.2 ms with no new worker requests.

Compared main and the combined code on the same machine, alternating order with the same supplied inputs. Two sets of 27 warm starts gave main and combined medians of 40.73 and 40.39 ms, then 81.11 and 81.04 ms under heavier system load. The generated eight-club quick-engine check covered six seeds, 229 through 234, for 16 weeks each. Each final career and RNG matched with no coach appointment. The 78 timed weeks after warmup took 5.80 s on main and 5.66 s combined. A shorter first sample showed a 1.5% higher weekly median on the combined code. These results do not establish sub-percent timing precision. They exclude interactive coach edits, loading artwork, live match rendering and disk I/O. The inherited choice to take a coaching job can affect staff assignments and teaching.

## Original studio work on 310fb91

New career > Coach and the Front office editor use the same editable Look data and WebGL worker as generated players and staff. Cards use the resulting 2D images. The front-facing camera replaces the drag and arrow-key rotation controls. An original brush follows the projected head shape and lays tapered strands over the lit scalp and long hair. Thumbnails draw fewer strands while keeping lock placement. The shader adds broken stubble, graduated beard edges, catchlights, iris detail, cheek warmth, skin texture, weave and collar piping. The new-career layout, stage backdrop, thumbnail framing, suggested names and birthday calculation remain in place. Typed names survive preset changes. See [asset rights](../ASSETS.md).

The 02B illustration remains a goal. At creator size the temples, long ends, beard transition and eyes still show the procedural construction. A stronger next step is a small set of artist-authored scalp masks, hair flow maps and tapered ends, evaluated on the current sculpt and multiple skin tones at both sizes. The existing pack needs no paid service. Without WebGL2 and OffscreenCanvas the fallback art and career data remain usable.

## Photo coverage

Run `node scripts/portrait-audit.mjs "<art folder>" --source --out coverage.json` on the complete local league. The optional source pass reuses file checks from the playable pass. It reads only CSV metadata and files named by the index. The aggregate JSON export refuses to overwrite a file. Use `--list` only locally because it includes personal details. No portrait directory crawl, external downloads or photographs in git.

A chosen art folder takes priority as a unit. Within that folder, player photos use the full normalized name and exact calendar birthday, including existing roster-ID-backed date corrections. Multiple files per identity, a shared photo across identities and conflicting game IDs are rejected. League affiliation does not limit the photo index. Real people without a usable photo retain the sweater or crest. An exact custom photo takes priority over a generated look. This pass does not add an upload service or merge multiple folders.

**Playable schema 14 career.** 729/736 NHL and 672/705 affiliate players have matches, or 1,401/1,441 real people. Of the 40 without photos, 26 have no file named and 14 have no identity in the table. The 344 invented players are separate. AHL here means the earlier minors assignment. The integration check above confirms the same counts on schema 15.

**Source table.** These rows include alumni, events and special categories. Count normalized name plus birthday once per category, then once across the table. Four keys have multiple game IDs and no photo named, so they count as unnamed. No named match was ambiguous, missing on disk or invalid in any category. The 16 incomplete rows lack a first name and belong to mascots. All 6,628 unique matched PNGs passed the CLI structure check and a separate Electron nativeImage bitmap decode (1,401 playable plus 5,227 others). This verifies file readability and table linkage. It cannot establish the likeness or distribution rights. See #168.

| Category | Rows | Complete keys | Verified | Unnamed | Incomplete rows |
| --- | ---: | ---: | ---: | ---: | ---: |
| NHL | 760 | 760 | 756 | 4 | 0 |
| (unlabelled) | 293 | 246 | 174 | 72 | 0 |
| NHL Alumni Association | 696 | 696 | 691 | 5 | 0 |
| International | 156 | 156 | 33 | 123 | 0 |
| AHL | 749 | 749 | 715 | 34 | 0 |
| Extraliga | 361 | 361 | 340 | 21 | 0 |
| Champions Hockey League | 116 | 116 | 74 | 42 | 0 |
| DEL | 358 | 358 | 332 | 26 | 0 |
| ECHL | 686 | 686 | 532 | 154 | 0 |
| SHL | 365 | 365 | 340 | 25 | 0 |
| HockeyAllsvenskan | 326 | 326 | 259 | 67 | 0 |
| Liiga | 534 | 534 | 441 | 93 | 0 |
| NHL Alumni All-time | 1 | 1 | 1 | 0 | 0 |
| National League | 404 | 404 | 366 | 38 | 0 |
| ICE Hockey League | 330 | 330 | 289 | 41 | 0 |
| TXT_LEAGUE_PROAM | 64 | 64 | 48 | 16 | 0 |
| TXT_LEAGUE_3ON3 | 7 | 7 | 0 | 7 | 0 |
| IIHF World Championship | 73 | 73 | 37 | 36 | 0 |
| TXT_LEAGUE_MASCOT | 29 | 13 | 13 | 0 | 16 |
| OHL | 548 | 548 | 205 | 343 | 0 |
| QMJHL | 375 | 375 | 250 | 125 | 0 |
| WHL | 551 | 551 | 398 | 153 | 0 |
| PWHL | 213 | 213 | 152 | 61 | 0 |
| IIHF Women's World Championship | 330 | 330 | 164 | 166 | 0 |
| IIHF World Junior Championship | 99 | 99 | 18 | 81 | 0 |
| Spengler Cup | 20 | 20 | 0 | 20 | 0 |
| **All, deduplicated** | **8444** | **8378** | **6628** | **1750** | **16** |

Excluding unlabelled and TXT_LEAGUE categories gives 6,393 matches across 8,051 keys. International and the three IIHF categories together have 252 of 658. The 6,644 named paths include 16 excluded mascot files. No search for unindexed files was performed.

## Verification

- The 11 focused tests in `portrait.test.cjs` and `art.test.cjs` cover prospects, promotion, former players, staff, custom coaches, reload, age, real flags, cross-league photos, incomplete identities, conflicts and invalid art. Seed 222. The earlier bounds check on 10,000 generated looks found zero failing after the neck and smile fix.
- Separate hidden Electron checks of the production renderer used fictional clubs, New career > Coach > Head and both outfits. Club selection had no page or panel overflow at 1024x768, 1280x720, 1440x900 and 1920x1080. The editor fit at 1024x768, 1920x1080 and 2560x1080. The ultrawide preset grid previously pushed the skin choices 64 px past its panel. Limiting grid width by viewport height preserves 242 px square choices there. The Library contains native 1280x720 before and after screenshots of fictional coach presets.
- `npm run check` passed TypeScript, 18 skill pairs and formatting. `npm run test:js` passed 833/833. `npm run smoke` passed with Electron 45.8.2 and a temporary custom club folder. It selected the female preset, set a typed name, switched to a male preset, started the career, visited all pages, ran a week, saved and reopened with the same coach name, record and date.

## Performance and integration

The source art is 4,693,512 bytes and the production portrait worker is 6,288,961 bytes including inlined data, up 2,127 bytes from 1e71c07. No new runtime dependency. One Electron run at 1280x720 measured 2,259 ms from the first worker post through bitmap return and 3-17 ms for subsequent large portraits. The first ten 240x160 thumbnails took 2-124 ms each, median 13 ms. Reopening the same grid reached ten drawn canvases in 3.6 ms with zero worker calls. Timings exclude final GPU presentation. Cold start remains a bottleneck. At 300 small and 16 large images the raw RGBA cache ceiling is about 65 MiB, excluding GPU, texture and temporary canvas overhead. No disk cache or rendered images in saves. Generated looks derive from career seed and person ID on demand, with no simulation draws. No paired long-career throughput, GPU memory, installer or updater measurement yet.

The inherited coach appointment still replaces the current head coach and uses the selected background for staff specialities. That behavior belongs to the prototype. No extra simulation draws are used for portraits. Check #168 and #177 before any distribution.
