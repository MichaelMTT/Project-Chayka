# Playoff outcomes and career navigation

Local branch `michael/176-series-outcome` from `5539ee2`, package 0.5.4-beta.1.
Linux x64, Node 24.24.0, Electron 45.8.2, headless, GPU disabled.
Only generated careers in temporary profiles. No production saves or downloaded artwork.
The Home branch at `0476b86` handles wording for clubs outside the playoffs.
The open Home extensions, tester fixes and queue PRs cover separate work.

## #176 • Missing outcome reproduced

Use the eight-club seed 5 fixture in tests/fixtures/shortBracket.cjs. It starts
on April 18, 2027 with four playoff clubs and best-of-three series. The lab
engine sets up the fixture. For the Electron check, play the tied final's
third game on April 30 with the built engine at 1024×768 without art.

1. Open Calendar as Cedar Valley and simulate today. Repeat as Lakehaven with
   Watch game → Play (Instant simulation) → Record result.
2. Test each with recaps disabled and enabled. Expect the result of the series,
   the opponent, deciding game and an action to take next.
3. On the base build, disabling recaps left Calendar open. Record result added
   a generic confirmation. Enabling recaps showed the game summary with Club
   news. Neither path explained the series outcome there. All four windows
   displayed content. A blank window remains unconfirmed.
4. With 0c9898f, Cedar Valley saw Champions, 2–1, Game 3 won 5–1. Lakehaven
   saw Lost the final, 1–2, Game 3 lost 1–3. The deciding score differs
   between these two independent games. The result appeared once on the
   visible page. With recaps off the app returned to Home. With them on the
   result accompanied the summary. Focus the game button, press Tab then Space
   to open the bracket. Reload and Continue showed the same result on Home.
   Season review and Draft (Jun 26) were present. No renderer errors.

Run `node --test tests/js/seriesOutcome.test.cjs`, then `npm run build:game`
and `npx --no-install electron tests/electron/series.cjs`. On headless Linux
append `--ozone-platform=headless --disable-gpu`. The deterministic check
compares both sides of each clincher through recordWatched and advance,
serializes and reloads results and checks that an already recorded game does
not trigger another outcome. A week crossing the clincher resolves the next
opponent. The panel reads results and grants no rewards.

Additional 1024×768 no-art checks on April 22 during the follow-up pass

- Cedar Valley's 2–0 win showed Opponent pending. Advancing a week from
  Calendar and returning Home showed Granite Falls as the opponent.
- Ashford's 0–2 loss offered Watch GRA at LAK. It opened the spectator view
  at 20:00 in the first period. Finishing a spectator game remains unchecked.

## #177 • Bounded layout and interaction audit

The matrix used the #176 development build before the focus fix. Repeat
each row at 1024×768, 1280×720, 1440×900 and 1920×1080 with no art and
with the smoke suite's synthetic club names and PNGs. Use seed 5 as above.
Fresh and veteran start from createLeague. For veteran advance by month
with the lab engine, assistant roster for blockers and runDraft when on
the clock until three seasons are in history. For the middle rows advance
the short bracket one day at a time as Ashford.

| Date | State | First-level tabs clicked per size and art setting | Home images off / on | Layout failures |
| --- | --- | ---: | ---: | ---: |
| 2026-10-07 | Fresh | 47 | 0 / 18 | 0 |
| 2027-04-22 | Eliminated | 48 | 0 / 12 | 0 |
| 2027-05-01 | Post-final, before draft | 48 | 0 / 6 | 0 |
| 2029-10-07 | Veteran | 52 | 0 / 26 | 0 |

Open Inbox, Calendar, Roster, Contracts, Transactions, Scouting, Draft,
League, Analytics, Staff, Finances, Owner, Settings and Home in order.
Click visible enabled tabs in the first tab list of each main page.
Check that main exists and its scroll dimensions exceed its client dimensions
by at most two pixels on either axis. All 32 configurations met that check
with no renderer errors. This measures page overflow only. Image counts
are DOM counts. The smoke suite separately checked a loaded logo.

### Verified focus defect

On the fresh seed at 1024×768 without art, open Roster → Players, select D
and activate the first sortable heading. Focus Adam Moravec, press Space,
focus Back and press Space. Expected the player button to regain focus.
Before the fix, the filter and displayed row order survived but focus fell
to BODY even though the button stayed mounted. After the fix the same
BUTTON regained focus, with identical filter and rows. No console errors.
The store test in tests/js/inboxCalendar.test.cjs failed before the fix and
passed afterward. The navigation history holds a weak reference only.

At the same size without art, a synthetic damaged record alongside a valid
career showed Damaged career and There are no earlier copies. Continue still
opened the valid career. A long generated name on Roster → Players rendered
with no page overflow. The standard smoke steps checked new career, position
filters, trade selections, week simulation, manual save, reload and Continue.
The cloud denied the single-instance socket. An isolated smoke-only copy of
the launcher skipped that lock and retained the temporary user data directory.
Linux D-Bus, udev and netlink warnings were separate from renderer errors.

### Remaining scope

- #169 owns full replay, missing recording, overtime, shootout, live coaching
  and preference checks. The panel is outside the viewer. Replay spoiler
  inspection and repeated spectator recordings still need hands-on testing.
- #170 owns the supplied-roster season and offseason. This pass used generated
  fixtures. No production restore, contract decisions, interactive draft room,
  lottery, affiliate assignments or full live seasonal rollover were tested.
- #177 remains open for nested tabs, club cards, full keyboard traversal,
  screen readers, disabled actions, long-list and cell clipping, visual
  comparisons, recovery from an existing backup, Windows and packaged checks.
  No feature suggestions are counted as verified defects.
