# Blue Line companion verification and roadmap

## v1.2.0 · release 2b6e4e1

- 178 Python tests passed, one optional save test skipped. 50 Node tests passed. Production build, installer extraction, metadata and packaged BeAGM8 viewer smoke passed. Smoke selectors now distinguish the franchise opener, inactive save controls, line combinations and team statistics from adjacent panels.
- GitHub latest offered 1.2.0 to 1.1.4 and suppressed it for 1.2.0. The updater downloaded and verified 215502336 bytes. SHA-256 was 99ffa45dbb65d437bd2882fb31a6b100c2fc1ad7e2c18d8252de4dbdbd0dc68e.
- Still open at publication: actual upgrade and restart, second PC, new contract batch persistence after an in-game day, and a fresh full-slot restore with Faceoff closed. See ROADMAP.md and KNOWN_ISSUES.md.

## Historical v1.1.4 checks

These development observations cover the changes in 1.1.4 and were collected against 1.1.3. The Windows preview uses the installed runtime with a separate local test profile. No game textures, player photos, franchise files or machine paths belong in the repository.

## What changed

The updater previously retained a ready installer after a failed metadata refresh. Checks now reset stale state, verify the download by streaming SHA-256, and allow a retry after interruption, bad content or a failed pre-launch verification. Tests use a controlled transport. The existing in-game save writer, backup verification and process checks remain in place.

The app now inspects the newest unverified save on the landing page, identifies autosaves, and prioritizes the detected saves over manual browsing. The controlled team's crest supplies the interface accent. The dashboard distinguishes preseason results from regular standings, shows the last result, and adds club scoring and a local watchlist. The watchlist is scoped by slot and club, so a replacement career using the same slot and club can inherit matches. Moving to a different slot starts a separate list.

Profiles keep the editor mounted while switching overview, attributes, statistics and portrait sections. The editor preserves the existing review step. Open Portrait to choose or drop PNG, JPG, JPEG or WebP. Reposition and zoom, preview, then save a 512 × 340 PNG. Reset removes the individual override and falls back to the linked folder or game cache. Local overrides use player ID and date of birth when possible and retain a lookup for legacy files. Generated identities without stable IDs may not survive renaming. Changing birth date can break identity matching. Folder matching is separate and accepts unique normalized names or enabled portrait IDs.

## Comparison and priorities

The installed MyFranchise 2.0.7 interface labels include franchise file selection, dashboard, team depth, edit player, contract and cap management, draft class, scouting, watchlist, trade center and value, progression reports, awards and career statistics. These are capability indicators, not proof of write-back or sync reliability. [MyMadden](https://www.mymadden.com/) describes export-based league synchronization, standings, player comparisons, draft history, news and moderated trades.

| Area | Blue Line today | Next hockey-specific step |
|---|---|---|
| Save selection and sync | Local slots, paired file checks, reviewed saves, manual reload | P0. Exercise desktop overwrite and restore across machines and validate interrupted recovery in a packaged upgrade. |
| Team and immersion | Controlled club crest, date, stage, last game, schedule and standings | P2. Add verified conference and division IDs, and distinguish inferred calendar dates. |
| Roster and development | Search, profile, ratings, position, local plans and stats | P3. Compare NHL and AHL players side by side, then chart changes across verified checkpoints. |
| Contracts and trades | Cap estimates, commitments and transactions | P3. Compare projected cap impact and organizational depth. Keep trade value and yearly clauses read-only until mapped. |
| Scouting and history | Draft tools, watchlist and available season lines | P3. Track prospect reports, draft outcomes, league records and awards across seasons. |
| Distribution | Private latest-release check and verified installer | P0. Complete authenticated upgrade and cancellation testing before stable packaging. |
| Media | Automatic local index, club branding and custom photos | P1. Verify missing IDs and alternate art. Require a reversible, supported texture path before game writes. |
| Performance | Lazy portraits, bounded cache, incremental ID coverage | P4. Measure cold starts on slower disks, virtualize large tables and test keyboard navigation and contrast. |

## Local asset findings

The local installation contained 203 Data and 61 Patch CAS files, with 22 and 17 TOCs respectively. The existing readers match named player and medium team texture records to BC3 data. The preview matched 3,472 of 3,666 enabled portrait IDs and extracted 395 crest files. These counts describe one installation. Six loose images were application icons and splash art. No validated associations were established for arena images, alternate logos, league marks or nationality flags. The scan runs after opening a franchise and reports phases. Coverage is cached per installation fingerprint. New or missing IDs can be retried without decoding existing photos. A changed archive fingerprint can require a full scan. Photos also offers a forced rescan.

**Custom photos are companion-only.** There is no validated writer for the game’s texture containers, associated indexes, mipmaps or patch precedence. Changing a player record to point to an existing ID cannot install a new texture. No original assets were modified.

## Verification matrix

| Area | Implemented and automated | In NHL 27 | Persistence or remaining check |
|---|---|---|---|
| Discovery | RC15, game and redirected save root detected. Manual slot parsed with 4,634 players and 33 checksums. | Correct controlled club loaded | Restarted preview read the September 18 slot. Independent base-roster import unverified. |
| Mixed edits | Python staging API, independent export validation | Six visible edits in one isolated franchise | All six reparsed and appeared on a second RC15 launch. This is not a new mixed-edit UI. |
| Date | Companion advance command remains unsupported | NHL 27 Advance Day moved September 17 to 18, 2026 | Saved in-game and reloaded. Blue Line showed the date and 0–1–0 preseason record. |
| Derived ratings | Direct stored-overall edits rejected | Speed 90 to 97, overall stayed 86 after advancement | Automatic recalculation, category stars, trade value and progression remain unverified. |
| Save protection | Unit tests and repeated recovery of a simulated completed swap on a disposable franchise | Game saved the trial copy | Desktop Overwrite and Restore still require separate testing with Faceoff closed. |
| Artwork | Real cold extraction, warm reuse, enabled-ID lookup, WebP drop, crop, reset, stale-version rejection | Existing game art only | Local portrait survived restart and reset restored game media. Game injection blocked. |
| Desktop | Production build, hidden Electron checks for latest slot, dashboard, profile sections, watchlist and portrait controls | Companion-only | Watchlist add, reload and removal passed. Narrow dialog checked at 1024. Full accessibility and performance audits pending. |
| Updates | Version selection from 1.1.2, same-version suppression, actual downloaded installer hash, simulated interruption, retry, tampering and offline checks | Not applicable | Live metadata blocked by absent GitHub CLI and Git for Windows. Authenticated download, setup, restart, failure recovery and settings preservation pending. |

Windows results were 115 Python and 15 Node tests passing. The Python suite emitted a dependency deprecation warning. Vite emitted module directive warnings. The local Electron harness used a test profile. The upstream Ottawa packaged smoke fixture and hosted Windows workflow were not run.

## Reproduction and remaining release gates

1. Use a disposable manual franchise and a separate profile. Record the original DATA, INDEX, NAME and metadata hashes. Do not use a primary save. Run `python -m pytest -q`, `node --test *.test.cjs` and `npm run build` with project dependencies.
2. On the tested St. Louis fixture, stage Fowler 17 to 77, Parayko speed 90 to 97, Holloway Top 6 F to Franchise, Neighbours accuracy Medium to High, Snuggerud RW to LW and McTavish surname to McTest. Review and export through the staging API. Use the isolated trial launcher. Inspect League → Edit Player, including the SPD column and selected jersey. Advance once in the game, save the isolated manual slot, then restart and recheck. No repeat is needed for the completed fixture unless a related mapping changes.
3. For the remaining manual save gate, close Faceoff and trial sessions. On a disposable configured slot, cancel a review, export, check unchanged source hashes, overwrite and verify the backup. Confirm the game loads the edit, then close it, restore and compare the entire tree. Include draft and host proposals in future testing.
4. The Windows workflow is manually dispatched, builds and tests on Windows, generates update metadata from the package version and installer hash, then creates a draft on master. Before publishing, run `node scripts/verify-release.cjs release/Blue-Line-Setup.exe release/update.json vX.Y.Z` with the intended tag. A local positive test used metadata reconstructed from GitHub's release asset digest, not the downloaded update.json. A wrong tag was rejected.
5. With authorized GitHub access and an isolated prior build, check download progress, interrupt and retry, cancel setup once, then install and restart. Verify the version, settings, paths, backup list, custom portrait, cache and no further prompt. Do not publish stable until this gate and the save gates pass.
