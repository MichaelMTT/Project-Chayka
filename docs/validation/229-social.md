# Social feed validation (#229)

## What the writer knows

The feed reads dated games, moves and public rumour records. It uses no simulation draws and writes no state. The public trade block is a snapshot for today because the list has no creation dates. Medical inbox notes stay private. Discipline stays with League Office and gets no replies. A trade reaction reads the original direction of the trade, even if the player later moves again. A shared name has no player link.

The first-goal post is a season first for a recent pick or young player on the user's team. The league and affiliate use separate scoring histories and game IDs. Only the first qualifying player in a game gets a post. Missing career seasons cannot establish a career first. The goalie of record may have played only part of the game, so the brick wall shows team stops. A shootout winner counts in the scoreboard, never as another recorded shot. No spatial shot locations are inferred. Standings use completed games through Sunday. The previous meeting comes from earlier results on this season's schedule. Postseason qualification is reported when the bracket is announced.

## Inspiration and examples

[Team roundups](https://www.nhl.com/utah/news/top-social-posts-of-2024-25-feature-6-24-25) and [club responses](https://www.nhl.com/news/topic/short-shifts/carolina-hurricanes-social-media-cup-congrats) informed the mix of club announcements and playful reactions. [Fan discussions](https://www.reddit.com/r/hockey/comments/1ylmoei/) and [hockey memes](https://www.reddit.com/r/hockeymemes/comments/1wqdya2/) informed the rival replies and short visual jokes. All new copy and drawings are original. No runtime network requests.

- The Midnight Change asks “Kraken win 4–3. Shots: SEA 32, NSH 31. Would you trade a point shot for another pass?”
- The Daily Deflection prints “Kraken retain exclusive rights to last laugh” above a sad puck after a Seattle win.
- Jo, Still Standing replies “We scored while I was making tea. I live in the kitchen now.”

## Weekly sampling

Compared the #228 head (1118d25, identical tree to merged 674d314) to this change. Use defaultConfig with seed 229, first generated and then imported via the rosterlab localTeams loader. Start at creation, collect feed before each of 60 weekly advance calls with quickEngine, apply assistantRoster on a blocker and stop if the season changes. Both runs reached the June 26 draft. Count each post ID once, categories by ID prefix before the first hyphen, and handles across authors and replies.

| Sample | Unique posts | Categories | Recurring handles | All handles | Graphic formats |
| --- | ---: | ---: | ---: | ---: | ---: |
| Generated before | 765 | 19 | 12 | 345 | 4 |
| Generated after | 1349 | 29 | 23 | 285 | 8 |
| Supplied before | 785 | 19 | 12 | 340 | 4 |
| Supplied after | 1342 | 30 | 23 | 277 | 8 |

The roster of regulars grew from 12 to 25. Total handles fell because named contributors and deduplicated replies replace some generic fan responses. More ordinary games now get a post. The window remains 45 days back, at most seven posts a day and 70 visible. Ten drawing formats are available. The receipt and brick wall did not appear in these samples. The quick engine gives both sides similar shot totals. A focused game fixture checks the 50 stops on 51 shots case. These samples measure writing coverage only.

## Combined check with the portrait creator

The integrated run on 72c6507 used the same weekly sampling method. The feed now gives club and fan accounts local addresses such as `@MIN.club` and `@BOS.fan9`. This separates clubs that share a city. Only a dated Trade notice matching the player's name and club announcement can produce a public request. An injury message with the same title, a private request and the body of the public notice all stay out of the feed.

| Roster | Posts | Categories | Distinct handles | Distinct reply texts | Graphic formats |
| --- | ---: | ---: | ---: | ---: | ---: |
| Generated | 1,349 | 29 | 328 | 236 | 8 |
| Supplied | 1,342 | 30 | 331 | 226 | 8 |

At each of 60 samples per roster the career serialized identically before and after reading Social. A fresh parse produced the same feed. Reappearing post IDs retained their text. No sampled feed had duplicate IDs, repeated nonofficial captions or a post dated in the future. Both samples reached the draft. This check covers public events available through that date. The responsive Electron check below passed with the combined renderer on both rosters and again with supplied clubs after the account change.

## Verification

- Run `node --test tests/js/social.test.cjs tests/js/rumors.test.cjs` for safety, date bounds, reproducibility, unchanged career data, score math, links and transaction threads.
- After a build, run `npm exec -- electron tests/electron/social.cjs` and repeat with a quoted `--art=<local art folder>` argument. It creates an isolated profile, loads the built game, opens a seeded career and writes native screenshots to the printed temporary directory. It exercises the five tabs at 1024×768, 1280×720, 1440×900, 1920×1080, 2560×1080 and 5120×1440. It also selects an author, clears the filter, sends an arrow-key DOM event to focused paging controls and follows a game and a club link. Both runs passed. Physical keyboard input, screen readers and phone devices were not tested.
