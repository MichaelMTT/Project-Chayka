# Changelog

Notes of betas are on their GitHub releases, made from [changes](changes/README.md). Michael sums them up here with each final version.

Earlier versions belong to the Blue Line companion, which is no longer in this repository. See [MIGRATION](MIGRATION.md).

## 1.0.4

Built-in NCAA rosters and scouting, plus named fictional depth for supported leagues. [Patch notes](changes/1.0.4.md).

## 1.0.3

College player lookup and tradable opening rights. [Patch notes](changes/1.0.3.md).

## 1.0.2

International contract talks, opening free agency, NCAA snapshot scouting and player previews. [Patch notes and local data requirements](changes/1.0.2.md).

## 1.0.1

Training camp, affiliate contracts, deadline trades, local league scouting, graded positional play, updated portraits and replay fixes. [Release notes and update instructions](changes/1.0.1.md).

## 1.0.0

The first stable Windows milestone brings together the 0.5.4 testing cycle and the integrated interface overhaul. GM profiles and guest onboarding, affiliate lineups, trade and draft reviews, in-game period controls, shot replay, readable coaching orders and compact layout fixes are included. The installer and incremental update now ship generated content without the legacy local asset collection. [Upgrade instructions and release notes](changes/1.0.0.md).


- [Playoff series results](changes/176-series-outcome.md) (#176).
- [Keyboard focus after Back](changes/177-focus.md) (#177).

## 0.5.4-beta.1

- Home counts a player on injured reserve once when it calculates average overall.
- Offer sheets show the last day you can match, the same day shown on the calendar.
- The Windows installer and portable ZIP include the pictures and tables in Chayka Assets when built with that folder. Starting a career or choosing a roster or folder no longer asks for a permission statement.
- Still to come in 0.5.4 is the option to let the assistant finish the draft in shortlist order.

## 0.5.3

- A folder with complete lineups can also give a new career its players, head coaches and ratings. The desktop game finds a folder named Chayka Assets by itself. Contracts and extra depth players are made up.
- Show club logos, club colours, player photos and flags from a folder on your computer. See [ASSETS](docs/ASSETS.md#your-own-pictures).

## 0.5.2, from 0.1.1

Versions 0.1.1 to 0.5.2 were merged together on 2026-12-25. The details, by version and person, are in the [team plan](https://github.com/MichaelMTT/Project-Chayka/blob/a205f4ab7e6f6e35fd5cc80f74ea97435935cbb6/docs/archive/TEAM_PLAN_TO_0.5.4.md#changes-by-version).

**Opening an older career changes it.** Ratings move to the new scale, and retired players keep career totals instead of every season. The career as it was stays on the list of earlier copies.

**World (0.5).**

- 0.5.0 Draft prospects and unsigned picks play in four invented junior and college leagues.
- 0.5.1 The world juniors, from December 26 to January 5. Every game can be watched.
- 0.5.2 Scouting, Draft and the comparison show each prospect's league, games and points.

**Match (0.4).**

- 0.4.0 You choose the six who play when the goalie is pulled, and pulling him helps.
- 0.4.1 Watch a finished game again by its goals, chances and penalties.
- 0.4.2 After a game: what worked and what did not, from its numbers.

**Office (0.3).**

- 0.3.0 Finances, Owner, Inbox and Calendar are pages of their own.
- 0.3.1 The draft is a page of its own.

**Hockey (0.2).**

- 0.2.0 Ratings are spread wider, with clear steps between the four lines (BL-001).
- 0.2.1 The game no longer reads NHL 27 saves (ends BL-002).
- 0.2.2 Clubs judge players by what they add to the lineup. Rank your own shortlist, and compare up to four prospects.
- 0.2.3 More faceoffs, fewer points by defenders, penalties drawn. Young players and late picks get more chances.

**Foundation (0.1).**

- 0.1.2 The number of star players stays level for 30 seasons.
- 0.1.3 Long careers take less than half the space.

**Changed.** Career format 5. Formats 1 to 4 open and are upgraded. Match engine 0.7.0. Games recorded on older engines still play.

## 0.1.0, independent foundation

**The game stands alone.** `npm start` and the package open the franchise directly. No Python, save, other game or network. The page's network requests are blocked.

**Fixed.** Numbers refer to the directive's backlog.

- BL-003 Contract talks run over several rounds. The price moves with a better offer, years and clauses count, and low offers are still heard. Repeated insults end talks.
- BL-004 Salaries take `$2,500,000`, `2.5M`, `850k` or pasted text, with steps and common amounts.
- BL-005 Back returns to the page you came from, with its filters and scroll. The extension list moves on to the next player.
- BL-006 Lines are split into even strength, power play, penalty kill and goalies, and say who may play there.
- BL-007 A player with a clause can be asked to accept one move to one club, and may refuse. The clause stays.
- BL-008 Any legal line change saves. A refused one names the player, the spot and what to do.
- BL-009 Unsigned rights can be found and traded, and show when they run out.
- BL-010 A modified clause holds a real list of clubs. A list that was not in the source stays unknown, and the player must agree.
- BL-011 One payroll calculation is used everywhere. A trade shows both clubs' payroll before and after.
- BL-012 Trades are judged on the roster after the trade, with recalls and assignments as part of it. Other clubs call up their own goalie.
- BL-013 Every deal shows years, end, free agent status, clause and kept salary.
- BL-014 A trade block tab, and trade buttons on player pages.
- BL-015 Commissioner tools can change or remove a clause.
- Computer clubs count their buyouts when they extend players. Before, one could end up far over the cap after decades.

**Added.** Extensions start when the running deal ends. Monthly backups with restore. Goals and wins above replacement. A check that plays the packaged app.

**Changed.** Career format 3. Format 1 and 2 careers open and are upgraded.
