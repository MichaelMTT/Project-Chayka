# Verification log • Windows RC15

## RC15 follow-up on 1.1.2 with PRs #1 and #2

Three isolated Windows sessions used copies of the same manual franchise. The packaged runtime ran with the proposed editor and recovery changes. Both exports passed 33 checksum checks on reparse. All five original slot files retained their baseline hashes.

| Roster field | Control | In-game result on initial load |
|---|---|---|
| Parayko speed | 90 | 97, overall stayed 86 |
| Fowler speed | 86 | 96, overall stayed 83 |
| Holloway potential | Top 6 F, MED | Franchise, MED |
| Neighbours accuracy | Top 6 F, MED | Top 6 F, HIGH |

The ratings batch and role edits used separate exports, each serving as the control for the other fields. Role edits used the staging API with one field per player and no biography edits. Parayko’s fighting tendency changed from Rarely to Often in the parsed slot (code 3). Its in-game label and behaviour remain unverified.

Both skaters displayed four skating stars before and after the speed changes. This does not establish how the game rounds or refreshes ratings. RC15 stalled once opening Details. After relaunch, League → Edit Player showed the values in the POT, SPD and SKT columns. Compare named rows because the banner can lag while scrolling.

The packaged session resolver corrected a deliberately stale cached PID using the trial executable path. After that trial closed, its session returned SESSION_LOST while another trial was running. This checks session identity only. Companion-driven advancement remains removed.

**Pending:** Repeat the Details path with an unedited control. Test desktop Overwrite and restore on disposable slots. Save each case in-game to a separate manual slot, quit, reload and compare the same columns. Simulate one day in NHL 27 and compare again, recording any roster changes.

## 1.1.2

- PASS — Verified programmatically only. 104 Python and 10 Node tests passed. Production build, installer extraction and packaged viewer smoke passed. Profile and roster previously shared a React key, retaining a stale editor after overwrite. The repeated desktop round trip with distinct keys left one profile open. Reopening its fields sent the new revision b285f3f9, confirmed by the backend, and showed 78. No stale request remained.

- PASS — Verified in-game. In an isolated Electron profile with a disposable manual BeAGM11 slot, reviewed Tim Stützle's assigned number 18 to 78. Cancel kept the proposed value and cleared the review. Reviewed again and chose Overwrite. The original backup matched byte for byte. Independently reparsing the result gave 78 in the player and registration records, 33 checksums and unchanged slot metadata. A fresh RC15 session opened the overwritten slot and displayed 78 in League → Edit Player. All 39 monitored live files retained their hashes. Local evidence in release/VerificationShots/overwrite-card.jpg.
- PASS — Verified programmatically only. Inspected Overview, Results, Roster, Studio and Settings at 1344 and 1024 pixels wide on BeAGM8. Checked the save reload controls, hidden roster tools, blocked Apply with no export, score list, review actions, pending field indicators and reset. The previous version's simulated day controls remain absent.
- NOT TESTED. Online host, draft-class and batch overwrites have not been exercised through the full Windows and in-game round trip. Start with a disposable manual slot. Review the proposed values, select Cancel, verify the draft, then review and select Export. Confirm the original slot hash is unchanged. Review again, close all game sessions and choose Overwrite. Confirm the latest backup under Results, reload the slot via Franchise → Load and compare the changed players and a control player. Restore the backup and compare with the original.

## 1.1.1

- PASS — Verified programmatically only. 104 Python and 10 Node tests. Legacy boot, auto, advance and result IPC requests are rejected without running a helper. Same-day imports and archived checkpoint hash checks remain covered.
- PASS — Verified programmatically only. Retrieved the private latest release and downloaded the published v1.1.0 asset using Git for Windows credentials. Its size and SHA-256 digest matched GitHub. The staged 1.1.1 updater correctly reported up to date. No installer was launched by this check. Full version-to-version update remains NOT TESTED.
- Historical baseline only. Before removal, a packaged Electron test selected two days via Results and reopened November 3 and November 4 checkpoints. All 39 monitored live hashes stayed unchanged. The old simulation steps below no longer apply to 1.1.1.
- PASS — Verified programmatically only. Installer extraction and packaged viewer smoke succeeded. A separate Electron test opened a temporary November 3 slot, substituted the next game-generated DATA and INDEX in the temporary folder, detected the new save and clicked Reload results. The synchronized snapshot showed November 4 without launching Faceoff. Verify final scores on a second computer.

## 1.1.0 automated checks

Run npm ci, npm run build and node --test *.test.cjs. Install requirements.txt in a Python 3.12 virtual environment. Install Pillow and tesserocr into release/extra as in the Windows workflow and set PYTHONPATH to release/extra before python -m pytest -q.

PASS — Verified programmatically only. 100 Python and 10 Node tests passed. Deprecation warnings remain. TypeScript production build, installer extraction and packaged viewer smoke passed with minimal PATH. Test files include test_slot_write.py, test_role_fields.py, test_edges.py, progress.test.cjs and discovery.test.cjs.

## Disposable franchise observations

- PASS — Verified in-game. A stale unrelated PID resolved to the isolated game. Closing the game produced a lost connection. Desktop controller code with packaged resources restarted the trial and advanced Ottawa from November 2 to 3, 2026. Recreating the controller from the checkpoint reached November 4. IPC was driven through a harness. A complete GUI restart remains pending. Final isolated run left all 39 monitored live file hashes unchanged.
- PASS — Verified in-game. Loading only an editor export gave Start Career. Combining the same edited DATA and INDEX with the matching NAME and sce_sys opened Ottawa. Edit Player and Activity Feed screenshots classified as unknown and league respectively after tightening recognition.
- PASS — Verified programmatically only. Disposable API apply and restore recovered original hashes. Simulated interrupted swap recovered the prior slot. Live replacement NOT TESTED.
- PASS — Verified in-game. Tim Stützle 18 to 78 on his NHL card. A game re-save parsed 78 in both locations with 33 integrity checks. Local evidence in release/VerificationShots/timcard.jpg.
- PASS — Verified in-game for combined edits. No biography change. Elite High to Franchise Low and Never to Often. November 3 reload showed Franchise Low. Parsed values 10, 4, 3 survived with 33 checks. See role-reload.jpg. Separate encoding tests cover 60 level and accuracy pairs, four fighting codes and invalid boundaries. Gameplay effects NOT TESTED.
- PASS — Verified in-game for one X-Factor. In League → Edit Player → Stützle → X-Factor, changed Elite Edges All-Star to Elite, saved, then changed to Specialist and saved again. Blue Line exported Specialist to Elite with 33 checks. A fresh process displayed the selected Elite icon and label. See edges-reload.jpg. Other abilities NOT TESTED.
- FAIL. Fitted overall matched 648/670 skaters and 68/70 goalies in the sample. Stars NOT TESTED.
- PASS — Verified programmatically only. Local discovery returned 12 slots. BeAGM8 showed Ottawa, October 22, 2026, 6–3–1 and 13 points. Local scan found 3,472 matched portraits, 395 crests and six loose files. Visual identity of every image NOT TESTED.

## Pending manual checks

1. On a separate PC create a disposable manual franchise and exit Faceoff. Set the three folders in Settings. Inspect and open its numbered slot. Compare date, team, points, record and a traded player's current club with the in-game roster.
2. Export one unused assigned number. Close game and trial processes. Use Results → Apply latest export. Restart Faceoff → Franchise → Load and select that same slot. Check roster and player card. Save, quit, reopen in both apps and record actual values. Use Results → View backups to restore, then repeat Load. Repeat for an affiliate and a traded player. Attempt duplicate and out-of-range values and confirm refusal.
3. From a fresh baseline per case, edit only potential, only accuracy, then only fighting. Repeat step 2 for a young forward, defender, goalie where supported and veteran. Record card text, raw values, date and any unrelated changes after one day. Repeat one field at a time for names, birth year, country, height, weight, hand, position, style, individual ratings, AAV, term and type. Compare overall and stars before and after a game. Do not infer fighting frequency from a card.
4. In Results start an isolated trial, check connection and simulate one day. Close both apps after import. Open the checkpoint, repeat and compare calendar, results and roster to the two saved days. Stop if a prompt is unknown.
5. For clauses, save before negotiation, record each year of the accepted offer and save immediately after signing. Repeat with the same player and terms changing only one clause year if available. For additional abilities, change one tier or slot per new save via League → Edit Player. Retain each complete slot for comparison.
6. In a separate private staging repository run the draft workflow. With two authorized test versions check update notes, cancellation, download integrity, failed install recovery, restart and retained settings. Verify no write or simulation can overlap installation. Production publication remains blocked.
