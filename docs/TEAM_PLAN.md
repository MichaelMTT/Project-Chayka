# Team plan: Michael and jsim19

Working paper for the two of us. It stays in this private repository and is not part of the packaged game.

The work is cut into small versions. In each one, both of us open **one pull request**, on different files. **Nobody waits.** When your part of a version is up, note it under [changes by version](#changes-by-version) and start your part of the next one. Michael reviews and merges the pull requests later, one at a time, in version order.

A version is closed when both parts are merged. Everything through 0.5.3 was merged on 2026-12-25. Versions 0.5.4 to 0.6.1 are planned below.

## Timeline

| Version | Michael | jsim19 | Closed |
| --- | --- | --- | --- |
| **0.1.0** Independent game | Done | | 2026-12-24 |
| **0.1.1** Measure first | Measure lineup ratings and the number of stars over 30 seasons. Find out why stars disappear. Change no rating | Import report: say which players were left out, and why (BL-002, part 1). Click through the installer on your PC | 2026-12-25 |
| **0.1.2** Right players | Fix the loss of players rated 90+ | Dropped. There is no import from a save any more | 2026-12-25 |
| **0.1.3** Smaller careers | Put every rating scale in one place, with no change in results | Keep totals for retired players instead of every season line. Saved careers go to format 4 | 2026-12-25 |
| **0.2.0** New ratings | BL-001: lines at 88+, 84, 80 and 77. New engine version | Test Michael's branch before the merge: labs, an old career, a season played by hand | 2026-12-25 |
| **0.2.1** Only the game | Remove the NHL 27 save tools and the import from a save | Nothing | 2026-12-25 |
| **0.2.2** Smarter clubs | Clubs use player value in trades and free agency | Prospect comparison and ranked lists on the Scouting page | 2026-12-25 |
| **0.2.3** Better hockey | Faceoffs, assists, defenders' points, penalties drawn | Clubs give young players and later draft picks a fair chance | 2026-12-25 |
| **0.3.0** Your office | Finances and owner goals as pages of their own | Inbox and calendar as pages of their own | 2026-12-25 |
| **0.3.1** Draft page | Nothing | The draft as a page of its own, out of Scouting | 2026-12-25 |
| **0.4.0** Extra attacker | A unit for a pulled goalie, and a pulled goalie that helps | Nothing yet | 2026-12-25 |
| **0.4.1** Moments | Watch a recorded game again by its moments | Nothing yet | 2026-12-25 |
| **0.4.2** Coaching feedback | After a game: what worked, what did not, from its numbers | Nothing yet | 2026-12-25 |
| **0.5.0** Prospect leagues | Junior and college leagues where prospects play and score | Nothing yet | 2026-12-25 |
| **0.5.1** World juniors | A tournament of national junior teams on the match engine, which can be watched | Nothing yet | 2026-12-25 |
| **0.5.2** Scouting by numbers | Nothing | Show each prospect's league and points on the Scouting page and in the comparison | 2026-12-25 |
| **0.5.3** Your own pictures | Logos, colours, photos and flags from a folder of the user | Nothing | 2026-12-25 |
| **0.5.4** Small fixes | Average overall on Home, and the last day to match an offer sheet | The assistant finishes your draft by your shortlist | |
| **0.5.5** Leagues abroad | Two or three invented professional leagues, with standings and season lines | Coaches: photos on the Staff page, and flags in the prospect lists | |
| **0.5.6** Moving abroad | Players sign abroad and come back. Clubs scout and sign them | A page for the leagues abroad | |
| **0.5.7** Long careers | Find what slows a 32-club career after 20 seasons, and fix it | Play a full season by hand and report. Try the installer | |
| **0.6.0** Other eras | Rules by era: clubs, schedule, points, overtime, roster and contracts | Nothing yet | |
| **0.6.1** Scenarios | Start conditions and goals on top of an era | Choose a scenario on the start page | |

**Version numbers.** The last number goes up for a small step that changes little in how the game plays. The middle number goes up when the game plays differently or gets a new area. Plans after 0.6.1 are in the [roadmap](../ROADMAP.md).

## What each step must show

| Version | Michael | jsim19 |
| --- | --- | --- |
| 0.1.1 | A lab result in `docs/validation` and the cause, written in `docs/SIMULATION_REALISM.md` | Players read = players brought over + players left out, with a reason for each |
| 0.1.2 | The number of 90+ players stays level for 30 seasons |  |
| 0.1.3 | The same seed gives the same league as before | An old career opens, its totals are unchanged, and a 50-season save is clearly smaller than 10.3 MB |
| 0.2.0 | All four targets met. Goals, payroll and trades stay in their ranges | A written test report on the pull request, with seeds and problems |
| 0.2.1 | The game builds, tests and packages without them, and careers still open | |
| 0.2.2 | Clubs get no worse, and no buyout spiral in 50 seasons | True ratings of prospects never appear on screen |
| 0.2.3 | Closer to the targets in `docs/SIMULATION_REALISM.md`, with goals unchanged | More regulars from rounds 2 to 7. The figures in `docs/LEAGUE_BEHAVIOUR.md` updated |
| 0.3.0 | Money adds up over 10 seasons | Every message opens what it is about, and Back returns to it |
| 0.3.1 | | A whole draft can be done on the page, and Scouting still works |
| 0.4.0 | The chosen six play, goals stay on target, older recordings still open | |
| 0.4.1 | Every goal of a recorded game can be watched with one click | |
| 0.4.2 | Every sentence can be traced to a number of that game | |
| 0.5.0 | Points add up with the results, careers stay small, the main league does not change | |
| 0.5.1 | A whole tournament is played, its games can be watched, and nobody plays twice in a day | |
| 0.5.2 | | The numbers match the League page, and true ratings still never appear |
| 0.5.3 | The same seed gives the same league without a folder, and a build with the folder includes its pictures and tables | |
| 0.5.4 | A test for each fix that fails without it | A test: listed prospects are taken first, in your order, and the scouts decide after that |
| 0.5.5 | Points add up with the results, the main league does not change for the same seed, careers stay small | Everything looks as before without a folder |
| 0.5.6 | Clubs keep to the cap, goals and payroll stay in their ranges over 20 seasons | Every player there can be opened, and Back returns |
| 0.5.7 | A time per season before and after, with the same results for the same seed | A written report with problems and seeds |
| 0.6.0 | Today's rules give the same results as before | |
| 0.6.1 | A scenario can be won and lost | A career without a scenario starts as before |

## Who changes what

The owner may edit the file during that version. Anyone else asks first.

| Version | Michael | jsim19 |
| --- | --- | --- |
| 0.1.1 | `scripts/leaguelab.mjs` | `fromSave.mts`, `importer.mts`, `Start.tsx`, `saveBridge.test.cjs` |
| 0.1.2 | `growth.mts`, `create.mts` | No game code |
| 0.1.3 | `create.mts`, `growth.mts`, `market.mts`, and the scale in `fromSave.mts` | `storage.mts`, `upgrade.mts`, `types.mts`, `season.mts`, `PlayerPage.tsx`, and other places that read `career` |
| 0.2.0 | Rating code and the engine | No game code |
| 0.2.1 | Everything that belonged to the save tools, `Start.tsx` | No game code |
| 0.2.2 | `clubs.mts`, `market.mts` | `scouting.mts`, `Scouting.tsx` |
| 0.2.3 | `src/renderer/engine/live.mts`, `value.mts` | `clubs.mts`, `growth.mts`, `lines.mts` |
| 0.3.0 | Navigation, `store.ts`, finance rules and page | New inbox and calendar files |
| 0.3.1 | No game code | `Scouting.tsx`, a new draft page |
| 0.4.0 | `live.mts`, `contract.mts`, `lines.mts`, `LineEditor.tsx` | |
| 0.4.1 | `match/`, `GamePage.tsx` | |
| 0.4.2 | A new rules file, `GamePage.tsx` | |
| 0.5.0 | New `world.mts`, `worldClubs.mts`, `World.tsx`. One line each in `season.mts`, `League.tsx`, `PlayerPage.tsx` | |
| 0.5.1 | New tournament files, `world.mts`, `season.mts`, `store.ts` | |
| 0.5.2 | No game code | `Scouting.tsx`, `ProspectCompare.tsx` |
| 0.5.3 | New art files, `localRatings.mts`, `create.mts`, `parts.tsx`, `Start.tsx`, `SettingsPage.tsx`, the desktop program and the package script | No game code |
| 0.5.4 | `core.mts`, `Home.tsx`, `restricted.mts` | The end of the draft in `season.mts`, `scouting.mts` |
| 0.5.5 | `world.mts`, `worldClubs.mts`, `types.mts` | `StaffPage.tsx`, `ProspectBoard.tsx`, `ProspectCompare.tsx`, `parts.tsx`, `art.mts` |
| 0.5.6 | `world.mts`, `market.mts`, `clubs.mts`, `season.mts` | `World.tsx`, `League.tsx` |
| 0.5.7 | `season.mts`, `records.mts` and what the measurement points to | No game code |
| 0.6.0 | A new era file, `create.mts`, `season.mts`, the engine | |
| 0.6.1 | A new scenario file | `Start.tsx` |

In 0.1.3 both of us come near `market.mts`, because it reads `career` for games played. Michael makes that one change for jsim19.

## How a version works

1. Make a branch named after you and the version, such as `michael/0.1.2-keep-stars`. Start it from **your own branch of the version before**, or from `main` if that one is merged.
2. Do your part of that version only, on the files listed for you.
3. Run `npm run typecheck`, `npm run test:js` and `npm run smoke`.
4. Write what changed in your place under [changes by version](#changes-by-version), in the same branch.
5. Open the pull request. Start its title with the version, such as `0.1.2: Keep the number of stars level`. If your branch started from an unmerged one, choose that branch as the base, so the pull request shows only the new work.
6. Go on with the next version. Do not wait for a review, a merge or the other person.

**If you need something the other one has not finished,** leave that piece out, say so in the pull request, and go on.

**If a review asks for changes,** make them on the branch of that version and merge it into your later branches.

### Merging

Michael merges, one pull request at a time and lowest version first. Before each merge: read the change, check that CI is green, and run the checks again if `main` has moved. After it, point the next pull request at `main`.

When both parts of a version are in, Michael updates `CHANGELOG.md` from the list below, sets the version in `package.json`, updates `DEVELOPMENT_STATUS.md`, builds the package and publishes it as a release in this private repository. Nobody edits those three files in a normal pull request, so they never conflict.

If a step turns out too big, split it and add a version here.

**Never commit** credentials or personal paths.

## Changes by version

Write only under your own name, so our branches do not conflict. Say what changed for the player or the project, and link the pull request.

### 0.1.1

#### Michael

- The labs measure each line and where star players come from. A new league starts with more stars than the draft can replace. No rating changed. [Pull request 17](https://github.com/MichaelMTT/Project-Chayka/pull/17)

#### jsim19

- The start page says how many players of an NHL 27 save are brought over, and lists who is left out and why. [Pull request 16](https://github.com/MichaelMTT/Project-Chayka/pull/16), merged
- The 0.1.0 installer was tried by hand on Windows 11.

### 0.1.2

#### Michael

- The number of players rated 90 or more stays level for 30 seasons. Draft classes have higher ceilings at the top. A running career gets this with its next class. [Pull request 18](https://github.com/MichaelMTT/Project-Chayka/pull/18)
- Known side effect: late in long careers a few good players start a season without a club. Fixed in 0.2.0.

#### jsim19

Dropped, see 0.2.1.

### 0.1.3

#### Michael

- Every rating scale of the game rules is in one file, `scale.mts`. Nothing plays differently: careers with the same seed are identical to before. [Pull request 19](https://github.com/MichaelMTT/Project-Chayka/pull/19)
- For jsim19: games played are counted in one place, `careerGames` in `core.mts`. Totals for retired players only have to be added there. The five rating limits in `season.mts` were left alone, because that file is yours in this version.

#### jsim19

- A retired player keeps career totals for the regular season, the playoffs and the affiliate, instead of every season line. The player page shows them. Players who still play keep every season. After 50 seasons a career takes 4.4 MB instead of 10.4. [Pull request 28](https://github.com/MichaelMTT/Project-Chayka/pull/28)
- The statistics of an earlier season no longer list players who have retired since, and the page says so.
- Careers use format 4. An older career is converted when it is opened. This cannot be undone, because the season lines are gone once it is saved.
- For Michael: `create.mts` still makes new careers in format 3, because it is your file in this version. They become 4 when they are opened, or at the first training camp. `upgrade.mts` from 0.2.0 has to run `keepTotals` for formats 1 to 3, and take 4 as well.

### 0.2.0

#### Michael

- Ratings are spread like those of NHL 27. First lines average 88, then 84, 80 and 78, and stay there for 30 seasons. Games, salaries and trades keep their level. [Pull request 20](https://github.com/MichaelMTT/Project-Chayka/pull/20)
- Players brought over from NHL 27 keep almost the same overall.
- Careers from earlier versions are converted when they are opened. The career as it was stays on the list of earlier copies for good. Roster files from 0.1 are converted too.
- New match engine 0.5.0. Games recorded on 0.4.0 still play.
- For jsim19: this uses career format **5**, because 4 is yours. When your step for format 4 lands, add 4 to the list in `upgrade.mts`. This version had to touch `season.mts`, `storage.mts`, `upgrade.mts` and `types.mts`, so expect small conflicts there with your 0.1.3 work.

#### jsim19

- Test report for Michael's branch, with seeds: [comment on pull request 20](https://github.com/MichaelMTT/Project-Chayka/pull/20#issuecomment-8073252549). Nothing broke. On new seeds the first line ends at 87.9 and the second at 83.0.

### 0.2.1

#### Michael

- The game no longer reads NHL 27 saves. The save tools, their Python service, their tests and the button "NHL 27 saves" are gone. Careers and roster files are not affected. [Pull request 21](https://github.com/MichaelMTT/Project-Chayka/pull/21)
- For jsim19: this removes the import report from 0.1.1 and ends BL-002, so there is no 0.1.2 part for you. Go on with 0.1.3. Smarter clubs is now 0.2.2 and better hockey 0.2.3.

#### jsim19

Nothing to do.

### 0.2.2

#### Michael

- Clubs judge a player by the goals he adds to their own lineup, in trades, free agency and contracts. They refuse a trade that leaves a hole in it, and say so.
- Clubs do **not** use a player's value (goals above replacement). Measured: what a player does beyond the rating does not follow the player to a new club.
- Clubs with the new judgement finish 2 to 5 points above clubs with the old one in the same league. No buyout spiral in 50 seasons. [Pull request 22](https://github.com/MichaelMTT/Project-Chayka/pull/22)
- For jsim19: the rules are in the new file `lift.mts`. `clubs.mts` changed in two places, club trades and `keepOwn`, and you edit that file in 0.2.3. Start that part from this branch, or expect a small conflict.

#### jsim19

- The shortlist on the Scouting page is a ranked list of your own. Move prospects up and down, or start from the scouts' order. Careers save it without a new format. [Pull request 29](https://github.com/MichaelMTT/Project-Chayka/pull/29)
- Up to four prospects can be compared side by side. One is marked as clearly highest only when the ranges do not overlap.
- A prospect whose potential is 99 could show it as a single number. Ranges now always stay ranges.
- For Michael: this was called 0.2.1 in the plan on this branch, and is 0.2.2 in your newer one. The assistant still picks by the scouts' order when it finishes your draft, not by your list.

### 0.2.3

#### Michael

- New match engine 0.6.0. Goals stay at the target. More faceoffs, slightly more assists, and defenders score less of the points: 27% instead of 31%, against 25% in NHL 27. Games recorded on older engines still play. [Pull request 23](https://github.com/MichaelMTT/Project-Chayka/pull/23)
- Goalies get credit for their own saves. Before, a good goalie seemed to face easy shots, so goalie value was mostly luck.
- Penalties a player draws are counted, shown as PD in the statistics, and part of player value.
- Not reached: 67 faceoffs a game instead of 86, too few one-goal games, and too many shorthanded goals. See `SIMULATION_REALISM.md`.
- For jsim19: no file of yours changed in this version. `clubs.mts` changed in 0.2.2, see there.

#### jsim19

- Clubs give young players and late picks more chances: they sign unsigned ones up to 25 for their affiliates, keep their own longer, and a close call at camp goes to the younger player. Late bloomers are more common. Rounds 3 to 7 fill 22% of rosters after 21 seasons instead of 16%. [Pull request 32](https://github.com/MichaelMTT/Project-Chayka/pull/32)
- Round 2 falls from 20% to 16%, so rounds 2 to 7 together go from 36% to 38%. Numbers in [LEAGUE_BEHAVIOUR](LEAGUE_BEHAVIOUR.md#who-fills-the-rosters-before-and-after-023).
- For Michael: this branch starts from your 0.2.2 and brings in 0.1.3 and 0.2.2 of mine, with the conflicts solved. `upgrade.mts` takes format 4, as you asked. The camp order and the new step before the market opens needed three small changes in `season.mts`. `lines.mts` did not have to change.
- For Michael: the way to the 30% of NHL 27 is the draft class in `scale.mts`. Over 80% of first-round picks play seven years later. I left it alone.

### 0.3.0

#### Michael

- New page **Finances**: income, costs, a forecast, home crowds, earlier seasons, and a ticket price you set. [Pull request 24](https://github.com/MichaelMTT/Project-Chayka/pull/24)
- New page **Owner**: three goals a season, judged after the final. Trust sets how much you may spend on staff.
- Careers from before open their books on their next day and get goals at the next training camp. The career format stays 5. Money adds up over 10 seasons.
- For jsim19: the navigation bar has room for Inbox and Calendar down to 1024 pixels. Add a page in `pages` in `store.ts` and in `icons` and `views` in `App.tsx`, and to the list in `chayka-smoke.cjs`. Owner messages arrive in the news as kind "Club"; they can open the Owner page with `go("Owner")`. This version also added a few lines to `season.mts`, `storage.mts` and `types.mts`.

#### jsim19

- New page **Inbox**: all messages, by kind or unread. Every message has a button that opens what it is about, and lists the players it names. Back returns to the same message. [Pull request 33](https://github.com/MichaelMTT/Project-Chayka/pull/33)
- New page **Calendar**, moved out of League: the month with your games, plus the dates of the league's year, hearings, offer sheets, trade offers and players expected back.
- Home shows the 12 newest messages and links to the inbox. A message there opens its subject too.
- What a message is about comes from its title, in `subjects.mts`, so older careers work and the career format stays 5. A title without a rule opens the page for its kind, so add a line there for a new message.
- For Michael: `openPage(page, tab)` in `store.ts` opens a page with a Back button. `go` still starts afresh. This version changed `store.ts`, `App.tsx`, `Home.tsx`, `League.tsx`, `sim.css` and `chayka-smoke.cjs`.
- For Michael: the message about an offer sheet says "Match it by" the day on which it is already settled. The last day to match is the day before, and the calendar shows that one. I left the message alone.

### 0.3.1

#### Michael

Nothing to do.

#### jsim19

- New page **Draft**, moved out of Scouting. Before the draft it shows your picks and your shortlist. During it you draft from the list or the comparison, see your next pick, and look up every pick. Afterwards it leads to the picks you can sign. [Pull request 34](https://github.com/MichaelMTT/Project-Chayka/pull/34)
- The shortlist filter opens in your own order. Scouting and Draft share the comparison.
- The waiting draft, the message on draft day and the calendar all open the new page.
- `ProspectBoard.tsx` holds the list of prospects for both pages, so new columns are added once.
- For Michael: one word changed in `season.mts`, where `blocker` now names the page Draft. The navigation bar is full at 1024 pixels: about 18 pixels are left.

### 0.4.0

#### Michael

- You choose the six skaters who play when the goalie is pulled, under Roster, Lines, Goalie pulled, and from the bench during a match. Existing careers get a default unit. [Pull request 25](https://github.com/MichaelMTT/Project-Chayka/pull/25)
- Pulling the goalie now helps. One-goal games went from 38.5% to 40.7%, and goals are at the target. New match engine 0.7.0; games recorded on older engines still play.
- For jsim19: `lines.mts` changed, which you edit in 0.2.3. New is `extraUnit`, and `repairLines` fills the unit in.

#### jsim19

Nothing yet.

### 0.4.1

#### Michael

- The page of a finished game has a Moments tab: goals, chances and penalties in a list beside the ice. Choose one to watch it, or watch them all in a row.
- It works for your own games, which are the ones kept in full. [Pull request 26](https://github.com/MichaelMTT/Project-Chayka/pull/26)

#### jsim19

Nothing yet.

### 0.4.2

#### Michael

- The page of a finished game starts with what worked and what did not, up to three of each: chances, finishing, goalie, special teams, faceoffs, penalties, zone entries, giveaways, periods, lines and pairs.
- Each sentence states numbers of that game. The game says something only when it is far from a usual game. Notes do not say why it happened. [Pull request 27](https://github.com/MichaelMTT/Project-Chayka/pull/27)
- The rules are in `feedback.mts`. When the match engine changes, run `feedbacklab.mjs` and update the usual values.

#### jsim19

Nothing yet.

### 0.5.0

#### Michael

- Draft prospects and unsigned picks play in four invented junior and college leagues, with standings, goals, assists and save percentages. See League, Prospects, and the page of each prospect. Existing careers catch up on the season with the next day. [Pull request 30](https://github.com/MichaelMTT/Project-Chayka/pull/30)
- Points are a clue about a player and not a rating, so scouting still matters.
- For jsim19: `worldLines(l, p)` in `world.mts` gives a prospect's seasons, this one first. Season lines of retired players are dropped, in line with your totals. The new fields are optional, so the career format does not change.

#### jsim19

Nothing yet.

### 0.5.1

#### Michael

- The world juniors: six national teams of players under 20, from December 26 to January 5, on the match engine. League, World juniors shows results, the table, scorers and earlier winners, and every game can be watched. Two messages tell you when it begins and who won. [Pull request 31](https://github.com/MichaelMTT/Project-Chayka/pull/31)
- A tournament is also a season line on the player's page.
- For jsim19: the two messages are of the kind "Scouting", in case your inbox groups them.

#### jsim19

Nothing yet.

### 0.5.2

#### Michael

Nothing to do.

#### jsim19

- Scouting and Draft show each prospect's league, games, points and points per game, or the save percentage of a goalie. Point at the league to see the club. [Pull request 35](https://github.com/MichaelMTT/Project-Chayka/pull/35)
- The comparison adds the club, goals and assists, the season before and the world juniors.
- The numbers are the season lines of the League page, read by `prospectNumbers.mts`. A test compares both pages. Another checks that a row holds only the scouts' ranges and results.
- The inbox opens the World juniors tab for its two messages, and the calendar shows the tournament.
- For Michael: this branch brings your 0.4.0 to 0.5.1 together with my 0.2.3 to 0.3.1. Two lists had conflicts, in `types.mts` and `League.tsx`. No game code of yours changed.

### 0.5.3

#### Michael

- Choose a folder with pictures under Settings or on the start page, and the game shows its club logos, player photos and flags. A career with invented players can wear the folder's clubs, and go back. Results do not change.
- A folder with complete lineups also gives a new career its players, head coaches and ratings. Contracts and extra depth are made up. The rules are in `art.mts` and `localRatings.mts`.
- `create.mts` takes these lineups. A career without them is the same as before for the same seed.
- The tables are described in [ASSETS](ASSETS.md#your-own-pictures). [Pull request 37](https://github.com/MichaelMTT/Project-Chayka/pull/37)
- For jsim19: `Crest` finds the logo by club name, so pass a whole club or a `name`. New are `Face` and `Flag` in `parts.tsx`.

#### jsim19

Nothing to do.

### 0.5.4

#### Michael

- Home shows the right average overall while a player is on injured reserve.
- The message about an offer sheet names the last day you can match it. The calendar already did.
- The Windows package picks up Chayka Assets from the project root. [Pull request 38](https://github.com/MichaelMTT/Project-Chayka/pull/38)

#### jsim19

Still open for 0.5.4. The assistant should draft from the shortlist in order, then use the scouts.

## Prompt for jsim19

Paste this into Codex or Claude Code, opened in a clone of `MichaelMTT/Project-Chayka`. It works for every version.

```text
You are working with jsim19 on Project Chayka, an independent hockey management
game. Do jsim19's part of the next version that has no pull request from
jsim19 yet, then go on with the one after it. Never wait for Michael, a review
or a merge.

Read first: AGENTS.md, CLAUDE.md, DEVELOPMENT_STATUS.md, docs/TEAM_PLAN.md on
the latest main, and the skill in .claude/skills for the area you change.
docs/TEAM_PLAN.md says what the version contains, which files are yours, what
it must show, and how to branch, record and submit it. Follow it.

For each version:
1. Branch from jsim19's branch of the version before, or from main if that is
   merged. Run the checks before changing anything. If they fail, tell jsim19.
2. Do only jsim19's part, on jsim19's files. If something needs Michael's
   files or unfinished work, leave that piece out and say so.
3. Add tests that fail without the change. Run npm run typecheck,
   npm run test:js and npm run smoke.
4. Write the change under jsim19's name in "Changes by version".
5. Open a pull request titled "<version>: <what changed>", based on the branch
   you started from. Say what you tested and what you could not test.
6. Start the next version. Do not merge anything.

Everything up to 0.5.2 is merged. Your next part is 0.5.4. If the plan has no
later version, stop and ask Michael for the next one.

Never commit credentials or personal paths.
```
