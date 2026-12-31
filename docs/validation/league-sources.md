# League identities and offline observations, 30 December 2026

The cutoff is the end of December 30 in America/New_York. Retrieval timestamps can fall on December 31 UTC. Page data can lag the retrieval date. These observations are neither a complete official transaction record nor proof of signing rights.

## New careers

A new 2026 career with 32 recognized distinct local NHL clubs, player lists and NHL rules uses the real competition browser, even if the contract overlay is unavailable. NHL and AHL continue to use the existing game model. The browser takes teams and players from the user's own folder. It requires every recognized club in the league to have a usable local listing and excludes duplicate aliases. Local player listings and simulated results remain separate from career contracts and actual season statistics. This change does not fill gaps in the game's existing opening estimates.

Generated Northland Junior League (njl), United College Association (uca), Nordic Junior League (nju), Central Junior League (cju) and Alpine Pro League (alpine-pro) have no one-to-one real equivalents. New real openings skip their games, labels and overseas offers. Unsourced prospect affiliations stay blank. Previously saved worlds, generated games, custom starts and historical modes retain their paths. An explicit generated start remains available. The snapshot below is a private audit, never a runtime or installer dependency.

## Coverage

Local columns count regular club identities and dated player rows from the supplied tables. Each retained local club and league has a logo path. File existence and artwork rights were not checked. Remote columns count separate observations from private diagnostics, with no live integration. A zero is missing evidence. Counting a URL does not establish that the image exists. The endpoint list and observed errors are in [the source register](../../scripts/league-sources.txt) and [offline reader](../../scripts/league-probe.mjs).

|Registry ID, name and key|Local clubs / players|Remote clubs / roster rows / club logo links|Evidence and limitations|
|---|---:|---:|---|
|0 NHL® NHL|32 / 760|32 / 805 / 32|Existing NHL pack, 645 incomplete prospect listings, 1,402 unique people. Separate 947 regular season club stat lines. Four All-Star entries excluded.|
|1 AHL AHL|32 / 749|0 / 0 / 0|[2026–27 schedule](https://theahl.com/news/ahl-unveils-2026-27-schedule), 32 clubs playing 72 games. Prior roster 403, no retry.|
|2 SHL elitserien|14 / 365|14 / 0 / 0|[Federation standings](https://stats.swehockey.se/ScheduleAndResults/Standings/20961), 25 scoring leaders.|
|3 Liiga SMLIIGA|17 / 534|0 / 0 / 0|[Transfers](https://www.liiga.fi/fi/uutiset/tassa-ovat-liigan-siirrot-kaudelle-2026-2027), 17 licences including Jokerit. Player page shell, candidate teams API returned 403.|
|4 DEL TXT_LEAGUE_DEL|14 / 358|14 / 396 / 14|[Clubs](https://www.penny-del.org/teams) and public Kader tables. 396 portrait references, age and handedness, no inferred dates of birth.|
|5 Extraliga ledniho hokeje TXT_LEAGUE_O2_EXTRALIGA|14 / 361|0 / 0 / 0|[Czech federation](https://kralovehradecky.ceskyhokej.cz/competition/standings/14). Hokej.cz returned 403.|
|6 National League TXT_LEAGUE_SWISS_LEAGUE|14 / 404|14 / 0 / 0|[SIHF standings](https://www.sihf.ch/fr/game-center/ligue/tableau/1-1). The legacy key refers to the top tier in this pack.|
|7 ICE Hockey League TXT_LEAGUE_EBEL|14 / 330|14 / 0 / 14|[Standings](https://www.ice.hockey/).|
|8 HockeyAllsvenskan Allsvenskan|14 / 326|14 / 0 / 14|[Standings](https://hockeyallsvenskan.se/).|
|11 OHL OHL|20 / 548|0 / 0 / 0|[Schedule](https://chl.ca/ohl/article/ohl-unveils-2026-27-regular-season-schedule/), 20 clubs. Direct page 403.|
|12 QMJHL QMJHL|18 / 375|0 / 0 / 0|[QMJHL](https://chl.ca/lhjmq/en/scores/2026-12-01/), 18 clubs. Direct page 403.|
|13 WHL WHL|23 / 551|0 / 0 / 0|[Schedule](https://chl.ca/whl/article/western-hockey-league-announces-2026-27-regular-season-schedule/), 23 clubs. Direct page 403.|
|15 ECHL TXT_ECHL|30 / 686|30 / 0 / 30|[Directory](https://echl.com/teams).|
|27 PWHL TXT_PWHL|12 / 213|12 / 0 / 0|[Expansion names](https://www.thepwhl.com/en/news/2026/november/10/pwhl-unveils-expansion-team-identities-ahead-of-their-inaugural-seasons). City aliases map to Detroit Clutch, Hamilton Havoc, San Jose Sea Lions and Vegas Vanguards.|
|NCAA men’s Division I|0 / 0|62 / 0 / 62|[Scoring offense](https://www.ncaa.com/stats/icehockey-men/d1/current/team/178), both pages. A scoring list can omit programs. Individual path 184 returned 404.|
|USHL|0 / 0|16 / 0 / 16|[Club links](https://ushl.com/).|
|Mestis|0 / 0|9 / 295 / 9|[Standings and team pages](https://mestis.fi/fi/). Includes annotated players outside the lineup. The directory root returned 404.|

The local total is 268 clubs and 6,560 player listings, with 32 coach photo paths. The remote observations have 191 club logo links and eight league mark references. Local and remote counts overlap. The game has no local team and player pairs for the last three leagues.

### Other registry rows

- 9 Champions Hockey League is a [24-club competition](https://www.chl.hockey/en/about-us/chl-format), with only five local team rows. 31 CHL is the Canadian umbrella. Neither creates another copy of a club.
- 20 [Spengler Cup](https://www.spenglercup.ch/en/tournament/teams) is an invitational. 24 [World Juniors](https://www.iihf.com/tournaments/2027/iihf-world-junior-championship-2027/tournament-format), 25 World Championship and 26 Women's World Championship are events. The three direct IIHF team routes returned 429. 28 4 Nations Face-Off is historical and the candidate NHL route redirected to a missing page. No event roster was imported.
- Categories 10 International, 14 Prospect Teams, 21 NHL Alumni Association, 22 NHL Alumni All-time, 32 USA, 33 RUS and 34 Rest Of World do not establish current league identities. No KHL inference.
- Excluded 16 CUSTOM_TEAMS, 17 EA SPORTS Hockey League, 18 TXT_LEAGUE_MASCOT, 19 TXT_LEAGUE_3ON3, 23 TXT_LEAGUE_PROAM, 29 EA NHL Divisional Showdown and 35 HUT. ID 30 is absent.

## Offline use

Use an external private folder. No script below accesses the network. Keep authorized exports and user assets outside the repository. The four local tables are leagues, teams, players and coaches CSVs. The optional final argument is the asset lane's schema 1 NHL pack dated December 30 Eastern.

~~~powershell
node scripts/league-import.mjs "$out" "$data" "$nhlPack"
node scripts/league-import.mjs "$out" --verify
node scripts/league-moneypuck.mjs "$moneyPuckInput" "$newOutputFile"
~~~

The first command writes league-20261230-v1.json. The manifest binds schema 1 to the SHA-256 of the serialized payload. Existing snapshots are never replaced. The payload carries source URLs, times, input hashes, registry aliases, local clubs, staff, optional provider observations and coverage. Local player IDs are folder scoped. A provider roster row without a durable ID belongs to that club and observation only. Never join on a name alone. To use only the local folder, omit the NHL argument and use a fresh external directory.

An authorized page export can be converted with the extract function in league-probe.mjs and stored as ID-20261230.json. Supply the originating HTTPS url, ISO retrieved timestamp, images as pairs of alt text and URL, links as triples of text, URL and image URL, and rows as text strings. Club-specific DEL and Mestis records use the league ID, hyphen and directory slug. Missing observations remain absent. The optional original NHL diagnostic files use nhl-20261230 with route slashes replaced by hyphens and a JSON object containing url, retrieved and data. Page layouts can change. Review row totals and source dates before relying on any new export.

[MoneyPuck.com](https://www.moneypuck.com/data.htm) permits its listed downloads for credited noncommercial use. Its separate offline adapter reads allPlayersLookup.csv, skaters.csv and goalies.csv from a supplied folder, or the dated three-file export. Use original dates. It retains only all-situation regular season totals. The private December 30 snapshot contains 3,462 bios, 837 skater lines and 87 goalie lines. All 924 lines joined by numeric ID to bios. These are season appearances, independent of current membership.

[The NHL terms](https://www.nhl.com/info/terms-of-service) restrict unauthorized automation. Existing observations are private diagnostics only. No further automated collection, enrichment or distribution is authorized by a successful response. [HockeyTech](https://www.hockeytech.com/scoring-stats-sites/) is a provider candidate without verified external permission. [Elite Prospects](https://www.eliteprospects.com/page/elite-propects-api) requires a subscription. No credentials, subscriptions, remote images or third-party data ship here. Obtain documented permission or authorized exports before any refresh. The next step is a licensed provider for missing rosters, prospect rights, staff and artwork.


## Identity review after 4448aed

Hamilton has two different clubs. The [AHL roster page](https://theahl.com/stats/roster/457) identifies Hamilton Hammers. The local AHL entry is team 39. The game's 2026–27 affiliation map assigns it to the New York Islanders. Team 391 is a separate local PWHL entry labelled PWHL Hamilton. The [league announcement](https://www.thepwhl.com/en/news/2026/november/10/pwhl-unveils-expansion-team-identities-ahead-of-their-inaugural-seasons) and saved PWHL team links support Hamilton Havoc. They have different logo paths. Neither label should replace the other. No name was changed in this follow-up.

The native comparison checked the displayed 32 NHL and 32 AHL names against the supplied tables, then all 204 background names against their league-specific mappings. Of the 268 displayed names, 144 matched a saved official club directory or standings after punctuation, spacing and accent normalization. The 124 remaining clubs in the AHL, OHL, WHL, QMJHL, Liiga and Czech Extraliga have local tables and varying degrees of supporting evidence. A schedule, licence count or individual example does not verify each club or every affiliation.

The [name map](../../src/renderer/sim/franchise/realLeagues.mts) records all 69 changes from local spellings, including expansions, sponsor changes, diacritics and shortened names. Reviewable examples include Kloten Flyers to EHC Kloten, Grizzly Adams Wolfsburg to Grizzlys Wolfsburg, Portland Winter Hawks to Portland Winterhawks and the four PWHL expansion labels. Full source and display names remain available as alias and name in the private snapshot.

### What the game shows

New career with the supplied pack opens NHL. Switch to AHL for affiliate standings. Under League → Other leagues → Local leagues, the Local league menu shows OHL, WHL, QMJHL, SHL, Liiga, HockeyAllsvenskan, DEL, Extraliga ledniho hokeje, ICE Hockey League, National League, ECHL and PWHL. National League here refers to Switzerland. World juniors (simulation) is a separate existing six-nation game event. It does not reproduce the official ten-team 2027 field.

The browser labels results as simulated and the local snapshot as read-only. Coverage reports the number with all recognized clubs, warns that rosters can be incomplete or out of date, and lists NCAA, USHL and Mestis under missing clubs or rosters on this pack. A recognized club requires a usable player listing. These checks establish club coverage, not complete dressed lineups or a season-specific rulebook. Placeholder teammates may fill vacancies in the separate local simulation. No player is assigned to a real team from nationality or a similar name. The three missing competitions require complete recognized club sets with local roster rows. A scoring list alone is insufficient evidence of full NCAA membership.

### Growth, eligibility and saves

The removed generated leagues supplied game statistics and peer comparisons, not the growth calculation in growth.mts. The separate Alpine offer is unavailable in real mode. Unlinked prospects have no generated junior club, schedule, game line or peer trend in that mode. The draft pool, rights records, development and World juniors eligibility remain in the career. The prospect board displays a dash for an unconfirmed club affiliation. The local browser does not assign career rights.

A paired three-month development check on a fresh supplied start retained all 248 pool records. 191 changed ratings and zero ratings differed from the generated-world control. There were no opening rights records in this build. A separate seeded test added a rights holder and confirmed unchanged ownership and equal ratings. This does not establish real prospect rights or verify multi-season progression. The native test covers reload of a newly created disposable career. No personal save was opened.

## Source decisions

A public URL, a date or a successful diagnostic is not a licence. Each row separates what is known about player coverage from the competition rules and permission questions. No automatic refresh, subscription, outreach or image download is enabled.

|Source|Rosters and statistics|League, rules and affiliations|Cache and retention|Logo and photo rights|
|---|---|---|---|---|
|User-supplied local CSVs|6,560 dated listings across 14 leagues|Game mapping and club identities only. The game simulates schedules and roster decisions.|Local personal input, original files untouched. No onward distribution clearance.|268 club paths, 14 league paths and 32 staff paths. No resale or packaging clearance.|
|NHL diagnostics|Current and prospect observations from the asset pack. Club statistics include other season appearances.|Conference and division fields. Prospect listing does not establish rights.|[NHL terms](https://www.nhl.com/info/terms-of-service) restrict unauthorized collection. No recurring collection or durable distribution permission established.|URL references only.|
|AHL, ECHL and Canadian major junior|No approved LeagueStat feed. The ECHL directory is not a player feed.|AHL 72 games and OHL and WHL 68 games in their official schedules. AHL affiliations from the existing game table, not independently reconfirmed league-wide.|HockeyTech access and retained exports require documented permission.|Local references and ECHL directory URLs only.|
|SHL, HockeyAllsvenskan, National League and ICE|Standings and selected leaders, no complete feed.|Standings support team identity. No full current rulebook validation.|Private observations only. Further collection and retention permission unverified.|Link presence only.|
|DEL and Mestis|Dated roster tables, no contract evidence.|Club identity checked. Active lineup status varies.|Permission for recurring collection and durable use unverified.|Reference URLs only.|
|Liiga and Czech Extraliga|Local roster fallback.|Licence announcement, transfers and federation standings are partial checks.|No automated source authorized.|Local paths only.|
|PWHL, USHL and NCAA|Directory or scoring evidence only for remote observations.|PWHL expansion names, USHL links and 62 NCAA scoring entries. No full affiliation or eligibility audit.|No general retention permission verified.|References only.|
|MoneyPuck.com|Listed NHL bios and season totals.|No roster rights, contracts or affiliation inference.|[Listed downloads](https://www.moneypuck.com/data.htm) for credited noncommercial use. No broader scraping permission.|No logo grant inferred.|
|Elite Prospects|Candidate only, no account or feed tested.|Coverage requires licensed scope.|[Developer terms §§2.7 and 3.2](https://developer.eliteprospects.com/legal/terms) per supplied legal review give 24 hours for live or in-season cache and 30 days for completed or historical data. A durable offline pack needs written retention terms.|Third-party content requires separate review.|
|Sportradar|Global Ice Hockey advertises over 80 competitions. No subscription, trial or endpoint test.|Data coverage is independent of the image catalogue. Verify each competition and contract.|No offline retention grant established.|NHL and NCAA men's catalogues are separate. Trials may carry watermarks. No automatic trademark or redistribution grant from master terms.|

The commercial provider entries record the supplied due diligence only. No new remote checks were made during this follow-up.

## Validation

The initial commit passed npm run check, 1,203 JavaScript tests and npm run smoke. The separate disposable test uses the built game and a full local pack. Run Electron with tests/electron/realLeagues.cjs and the local asset folder as its argument. New career, League, Other leagues, all 12 selections and Continue were verified with 204 background clubs before and after reload. A separate checkLeague round trip retained generated competitions on a copy with no new flag. Both the combined and local-only snapshots reopened with matching hashes. No production save, installation, commercial permission or long-term simulation was tested.

The follow-up passed all 1,204 JavaScript tests. After the final tab label edit, the type and formatting checks, Electron smoke and expanded native route test passed again. Native coverage included all 268 club names on both sides of Continue and the displayed absence of NCAA, USHL and Mestis. A separate in-memory test withheld one OHL club and the OHL was then excluded too. Generated, custom non-NHL rules, 2025 and unflagged legacy copies retained their four prospect competitions. A 2026 local start without the contract overlay still selected real competitions.
