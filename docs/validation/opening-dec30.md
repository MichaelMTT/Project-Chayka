# Supplied roster update through December 30, 2026

For a new 2026 league using the complete supplied 32-club NHL setup, the [December 27 base](M32.md) receives 28 verified assignment decisions and 14 additional contracts. The calendar still starts in October. The new opening pool has 1,531 candidates with 1,320 known cap charges. The simulation chooses depth from that pool, so candidate counts exceed contract counts. Confirmed recalls take priority within each position group. Confirmed loans rank behind untracked players. Each affiliate still needs a playable lineup. Injuries, emergency status expiry and suspensions are not replayed into October.

## Contracts

- **New Jersey, Timo Meier**. Local 11879, born October 8, 1996. [The Devils announced](https://www.nhl.com/devils/news/meier-signs-8-year-deal-with-devils-release-345067524) $8.8M AAV through 2030–31. Five years remain including 2026–27, with $7.75M cash salary this season. The game uses the cap hit. His [December 29 lineup](https://www.nhl.com/news/new-jersey-devils-utah-mammoth-game-preview-december-29-2026) corroborates his organization. No evidence to release him or assign a new deal.
- **Dallas, Cal Petersen**. [December 28 signing](https://www.nhl.com/stars/news/dallas-stars-sign-goaltender-cal-petersen-to-one-year-two-way-contract-122826) for the remainder of 2026–27. [Cap charge](https://puckpedia.com/signing/10861) $850,000 and [minors pay](https://www.dailyfaceoff.com/news/dallas-stars-sign-cal-petersen-one-year-two-way-contract-nhl-ahl-texas-news) $300,000 annualized. The assignment follows clearance. His local unsigned identity no longer creates a second available player.
- **Detroit, Dylan James**. [Two-year entry deal starting in 2026–27](https://www.nhl.com/redwings/news/red-wings-sign-dylan-james-to-two-year-entry-level-contract) at [$1,050,000](https://puckpedia.com/signing/10324) and [$82,500 minors](https://www.capfreeze.com/players/dylan-james.html). His [NHL debut](https://www.nhl.com/redwings/news/he-handled-himself-well-dylan-james-takes-in-every-moment-of-nhl-debut-with-red-wings) establishes rookie eligibility.
- **Minnesota, Rieger Lorenz**. [Two-year entry deal starting in 2026–27](https://www.nhl.com/wild/news/topic/press-release/minnesota-wild-signs-defenseman-ben-dexheimer-and-forward-rieger-lorenz-to-entry-level-contracts-041526) at [$1,013,750 with $82,500 minors](https://puckpedia.com/player/rieger-lorenz). Minnesota confirms his October 10 NHL debut.
- No additional contiguous extension was verified for these dates. All 40 existing signed future deals remain separate in `contract.next`. Clause schedules, performance bonuses and unreported terms remain unverified. Existing opening estimates persist.
- **Deferred**. [St. Louis signed junior forward Maddox Dagenais](https://www.nhl.com/blues/news/blues-sign-dagenais-to-entry-level-contract) on December 30. The club confirms three years, without an effective first charged season or cap figure. The game models unsigned rights and active pro contracts. Neither accurately represents a signed junior still in Quebec with possible entry slide. Do not turn him into an AHL signing or mark him unsigned.

## Affiliate contract review

Of the 245 original AHL rows without NHL terms, 34 leave the new-career selection pool. The original id and birthday must still match to recognize the supplied folder. No excluded player becomes a free agent. The simulation does not have an AHL-only employment category, so an excluded player with an affiliate contract stays outside the NHL organization model.

- **Dallas**. [Texas](https://www.texasstars.com/news/detail/recent-signings-in-stars-organization) and the [AHL contract chart](https://capwages.com/teams/dallas_stars) identify Sgarbossa, McKenzie and Becker as AHL signings. [Lind](https://abbotsford.canucks.com/media/news/canucks-announce-2026-27-opening-night-roster) signed with Abbotsford, [Wheatcroft](https://www.chicagowolves.com/wp-content/uploads/2026/10/WOLVES-BIOS-10-11.pdf#page=16) with Chicago and [Tuomaala](https://www.lhc.eu/article/422atjp-30c01/view) with Linköping. [Milwaukee](https://www.milwaukeeadmirals.com/team/roster/) lists Karow. His contract type remains unresolved.
- **Ottawa**. [Harrington](https://bellevillesens.com/2026-belleville-sens-offseason-player-tracker/) and [Hookey](https://chl.ca/ohl-attack/article/attack-captain-landen-hookey-signs-ahl-contract-with-belleville-senators/) have AHL deals. [Hamara](https://www.sportsnet.ca/hockey/nhl/players/tomas-hamara/85c6eaf9-82f9-4b04-85e7-e20303f77b3f) moved to [Mountfield HK](https://www.mountfieldhk.cz/hrac.asp?id=2192&sezona=2027).
- **Islanders**. [Hamilton's AHL contracts](https://capwages.com/teams/new_york_islanders) cover Highmore, Sharpe, Fanti, Scanlin, Ellis, Rowe and Thiesing. [Tappara](https://www.tappara.fi/fi-fi/article/uutiset/jesse-pulkkinen-tapparan-takalinjoille/7696/) signed Pulkkinen.
- **Washington**. [Hershey's AHL contracts](https://capwages.com/teams/washington_capitals) cover Smith, Bitten, Bjorklund, Jackson, Biakabutuka, Luypen, McCallum, Parsons, Morrison, Cruikshank and Beck. The Bears confirm the deals for [Bjorklund](https://www.hersheybears.com/news/bears-sign-goaltender-garin-bjorklund-to-ahl-deal), [Biakabutuka and Parsons](https://www.hersheybears.com/news/bears-add-pair-of-defensemen-for-2026-27-season) and [Cruikshank](https://www.hersheybears.com/news/bears-re-sign-grant-cruikshank-for-2026-27-season). [McDonald was released](https://www.hersheybears.com/news/bears-grant-jon-mcdonald-mutual-release-from-ahl-contract).
- **Boston**. Providence confirms AHL contracts for [Wanner](https://www.providencebruins.com/post/providence-bruins-recall-ryan-tattle-and-max-wanner-from-mariners) and [Andreev](https://www.providencebruins.com/post/providence-bruins-sign-max-andreev-to-one-year-ahl-contract). The Andreev and Andreyev rows share the same birthday and club. [Olomouc](https://www.hc-olomouc.cz/) announced Väisänen. Additional [Providence AHL deals](https://capwages.com/teams/boston_bruins) remain in the unverified depth pool pending sufficient replacements to dress both lineups.

These exclusions remove 25 AHL contract rows, one alias and eight changes of affiliation or releases. They do not supply 34 new cap hits. The 211 remaining candidates without recorded NHL terms can still receive simulated depth contracts. In the supplied seed 47 start, this count fell from 132 to 116. Dallas, Ottawa, the Islanders and Washington each have recorded hits for all selected players. This does not establish that each organization is complete.

### Additional signed players

The [Texas roster](https://www.texasstars.com/news/detail/texas-stars-announce-2026-27-opening-night-roster), [December recall of MacDonell](https://www.texasstars.com/news/detail/angus-macdonell-recalled-from-idaho-and-reassigned-to-texas), [Belleville roster](https://bellevillesens.com/roster/), [Hamilton roster](https://www.hamiltonhammers.com/players/) and [Providence roster](https://www.providencebruins.com/post/providence-bruins-announce-opening-night-roster) establish affiliate placement. Individual contract pages establish the active charges and affiliate rates below. The first entry season is used for waiver eligibility, including any slide seasons. The years remaining include 2026-27. Future extensions remain separate.

| Club | Contract                                                                        | First entry season | Years left | 2026-27 NHL cap hit | AHL annual rate |
| ---- | ------------------------------------------------------------------------------- | -----------------: | ---------: | ------------------: | --------------: |
| DAL  | [Jack Anderson](https://puckpedia.com/signing/10270)                            |               2026 |          2 |          $1,050,000 |         $85,000 |
| DAL  | [Christian Fitzgerald](https://puckpedia.com/signing/10325)                     |               2026 |          1 |            $952,500 |         $85,000 |
| DAL  | [Emil Hemming](https://puckpedia.com/player/Emil-Hemming)                       |               2024 |          3 |            $941,667 |         $85,000 |
| DAL  | [Angus MacDonell](https://puckpedia.com/signing/9530)                           |               2025 |          2 |            $950,000 |         $82,500 |
| DAL  | [Aram Minnetian](https://puckpedia.com/signing/10288)                           |               2026 |          3 |          $1,075,000 |         $82,500 |
| OTT  | [Matthew Andonovski](https://puckpedia.com/player/matthew-andonovski/contracts) |               2024 |          2 |            $924,166 |         $82,500 |
| OTT  | [Blake Montgomery](https://puckpedia.com/signing/10331)                         |               2026 |          3 |          $1,075,000 |         $85,000 |
| OTT  | [Hoyt Stanley](https://puckpedia.com/signing/10302)                             |               2026 |          3 |          $1,075,000 |         $82,500 |
| NYI  | [Kashawn Aitcheson](https://puckpedia.com/player/Kashawn-Aitcheson)             |               2026 |          3 |          $1,075,000 |         $85,000 |
| NYI  | [Cole Eiserman](https://puckpedia.com/player/COLE-EISERMAN)                     |               2026 |          3 |          $1,075,000 |         $85,000 |
| BOS  | [Attilio Biasca](https://puckpedia.com/player/attilio-biasca)                   |               2026 |          2 |            $980,000 |         $85,000 |

Use the season breakdown for MacDonell and Andonovski. Their current charges differ from the original contract averages. [Hemming's breakdown](https://capwages.com/players/emil-hemming) reflects two slides. The game uses the cap hit for Fitzgerald and Biasca, excluding performance bonuses. No trade protections, salary guarantees or additional extensions were inferred.

## Organization coverage

All linked NHL club news indexes contained dated entries in the December 27–30 window. The [NHL trade tracker](https://www.nhl.com/news/topic/trade-coverage/2026-27-nhl-trades) showed December 16 as the latest completed trade when checked. [The AHL transaction index](https://theahl.com/stats/transactions/0/94) did not expose its interactive rows to this review. Asterisked moves use corroborating secondary reporting and the [moves tracker](https://capwages.com/moves). Prefer club announcements when dates differ. A dash means no applicable assignment verified here. It does not certify an unchanged roster. For every team, AHL-only contracts, unsigned prospect rights and all active terms remain incompletely audited.

The first three counts are base candidates, base known cap hits and future extensions. NHL and AHL count only the 28 original moves and the Petersen, James and Lorenz additions. The 11 additional affiliate contracts are listed separately above. Day numbers are in December.

| Club news | Base | Hits | Next | NHL | AHL | Evidence and exceptions |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| [ANA](https://www.nhl.com/ducks/news/) | 46 | 40 | 2 | 1 | 0 | 28 [Brossoit recalled](https://www.nhl.com/ducks/news/ducks-recall-brossoit-from-san-diego-x9288) |
| [BOS](https://www.nhl.com/bruins/news/) | 53 | 40 | 2 | 0 | 1 | 28 [Zajicek assigned](https://www.nhl.com/bruins/news/bruins-assign-simon-zajicek-to-providence-x1478) |
| [BUF](https://www.nhl.com/sabres/news/) | 47 | 42 | 2 | 0 | 0 | — |
| [CAR](https://www.nhl.com/hurricanes/news/) | 45 | 39 | 2 | 0 | 0 | — |
| [CBJ](https://www.nhl.com/bluejackets/news/) | 45 | 41 | 0 | 0 | 0 | — |
| [CGY](https://www.nhl.com/flames/news/) | 51 | 37 | 0 | 0 | 1 | 29 [Othmann assigned after clearance](https://flamesnation.ca/news/calgary-flames-brennan-othmann-clears-waivers-assigned-wranglers) * |
| [CHI](https://www.nhl.com/blackhawks/news/) | 48 | 39 | 2 | 0 | 0 | — |
| [COL](https://www.nhl.com/avalanche/news/) | 45 | 41 | 2 | 0 | 0 | — |
| [DAL](https://www.nhl.com/stars/news/) | 45 | 38 | 2 | 0 | 3 | 29 [Petersen and Burroughs assigned](https://www.dailyfaceoff.com/hockey-player-news/roster-moves/page108) *. Halverson recalled 27, [back to Texas 30](https://www.cbssports.com/nhl/teams/DAL/dallas-stars/transactions/) * |
| [DET](https://www.nhl.com/redwings/news/) | 47 | 40 | 1 | 1 | 0 | 29 [Dylan James recalled on emergency basis](https://www.nhl.com/redwings/news/red-wings-recall-dylan-james-from-grand-rapids-under-emergency-conditions) |
| [EDM](https://www.nhl.com/oilers/news/) | 49 | 42 | 0 | 1 | 0 | 30 [Brown recalled](https://www.nhl.com/oilers/news/release-oilers-place-shakir-mukhamadullin-on-ir-recall-josh-brown-from-condors). [Jones waived](https://www.nhl.com/news/release-oilers-place-max-jones-on-waivers-12-29-26), assignment unconfirmed |
| [FLA](https://www.nhl.com/panthers/news/) | 53 | 42 | 2 | 0 | 0 | — |
| [LA](https://www.nhl.com/kings/news/) | 48 | 42 | 1 | 1 | 0 | 28 [Kirsanov recalled](https://www.nhl.com/kings/news/la-kings-make-pair-of-roster-moves-dec-28) |
| [MIN](https://www.nhl.com/wild/news/) | 49 | 41 | 0 | 1 | 0 | [Lorenz recalled 27](https://www.nhl.com/wild/news/topic/transactions/minnesota-wild-recalls-forward-rieger-lorenz-from-iowa-122726), returned 28 *, [recalled again 30](https://www.nhl.com/wild/news/minnesota-wild-recalls-forward-rieger-lorenz-from-iowa-123026) |
| [MTL](https://www.nhl.com/canadiens/news/) | 49 | 38 | 3 | 2 | 1 | 29 [Florian Xhekaj and Engstrom recalled](https://www.nhl.com/canadiens/news/f-xhekaj-and-engstrom-recalled-from-laval-rocket-dec-29-2026). [Berard recalled 27, back to Laval 30](https://www.nhl.com/canadiens/news/topic/personnel-moves/brett-berard-loaned-to-laval-rocket-dec-30-2026) |
| [NJD](https://www.nhl.com/devils/news/) | 52 | 41 | 2 | 1 | 1 | 28 [Vilen loaned](https://www.nhl.com/devils/news/devils-loan-vilen-to-utica-transaction-12-28-26). 30 [Edwards recalled](https://www.nhl.com/devils/news/topic/transactions/silaev-ir-edwards-recalled-transaction-12-30-26) |
| [NSH](https://www.nhl.com/predators/news/) | 48 | 40 | 0 | 1 | 0 | 29 [O'Hara recalled](https://www.nhl.com/predators/news/predators-recall-cole-o-hara-from-milwaukee-ahl-2026-12-29) |
| [NYI](https://www.nhl.com/islanders/news/) | 49 | 41 | 0 | 0 | 1 | 28 [Kotai loaned](https://www.nhl.com/islanders/news/isles-day-to-day-josh-kotai-loaned-to-hamilton-ahl) |
| [NYR](https://www.nhl.com/rangers/news/) | 50 | 44 | 1 | 0 | 0 | [Raddysh waived](https://www.dailyfaceoff.com/news/new-york-rangers-place-taylor-raddysh-waivers-nhl) * on 30, outcome pending |
| [OTT](https://www.nhl.com/senators/news/) | 43 | 40 | 1 | 0 | 1 | 30 [Yakemchuk assigned](https://www.cbssports.com/fantasy/hockey/news/senators-carter-yakemchuk-reassigned-to-ahl/) * |
| [PHI](https://www.nhl.com/flyers/news/) | 48 | 42 | 2 | 0 | 1 | 27 [Kolosov loaned](https://www.phantomshockey.com/blog/2026/12/27/transactions-kolosov-loaned-to-phantoms-2/) |
| [PIT](https://www.nhl.com/penguins/news/) | 51 | 41 | 1 | 0 | 2 | 29 [Gustafsson and Pietila assigned](https://www.nhl.com/news/pittsburgh-penguins-ottawa-senators-game-preview-december-31-2026) before Tuesday’s game, corroborated in [affiliate recap](https://www.wbspenguins.com/penguins-weekly-12-29-26/) with conflicting date |
| [SEA](https://www.nhl.com/kraken/news/) | 48 | 42 | 0 | 0 | 0 | — |
| [SJ](https://www.nhl.com/sharks/news/) | 46 | 39 | 1 | 1 | 2 | 28 [Giles recalled, Chernyshov and Musty assigned](https://www.cbssports.com/fantasy/hockey/news/sharks-igor-chernyshov-off-ir-sent-to-minors/) * |
| [STL](https://www.nhl.com/blues/news/) | 45 | 41 | 0 | 0 | 1 | 28 [Walker assigned](https://www.nhl.com/blues/news/walker-assigned-to-springfield-x3206). Dagenais deferred below |
| [TBL](https://www.nhl.com/lightning/news/) | 52 | 43 | 0 | 3 | 0 | 28 [Dominic James recalled](https://www.nhl.com/lightning/news/tampa-bay-lightning-recall-forward-dominic-james-from-ahl-syracuse-crunch-dec-28-2026), 29 [Abruzzese and Pelletier recalled](https://www.nhl.com/lightning/news/tampa-bay-lightning-recall-forwards-nick-abruzzese-jakob-pelletier-from-ahl-syracuse-crunch). [Kucherov suspended](https://www.nhl.com/news/nikita-kucherov-suspended-by-tampa-bay-lightning), no completed trade verified |
| [TOR](https://www.nhl.com/mapleleafs/news/) | 53 | 43 | 1 | 0 | 0 | — |
| [UT](https://www.nhl.com/utah/news/) | 44 | 37 | 2 | 0 | 0 | — |
| [VAN](https://www.nhl.com/canucks/news/) | 50 | 43 | 1 | 2 | 0 | 27 [Fix-Wolansky and Thomas recalled](https://www.sportsnet.ca/nhl/article/canucks-place-pettersson-on-injured-reserve-recall-fix-wolansky-from-ahl/) * |
| [VGK](https://www.nhl.com/goldenknights/news/) | 49 | 44 | 3 | 0 | 0 | — |
| [WPG](https://www.nhl.com/jets/news/) | 47 | 39 | 1 | 0 | 1 | 29 [DiVincentiis loaned](https://www.moosehockey.com/news/roster-moves-dec2926/) |
| [WSH](https://www.nhl.com/capitals/news/) | 56 | 44 | 3 | 0 | 0 | — |
| Total | 1551 | 1306 | 40 | 15 | 16 | 31 final destinations |

## Contract evidence review

The [40 recorded extensions](../../src/renderer/sim/franchise/openingExtensions2026.mts) match the signing clubs and terms in the linked announcements. PuckPedia signing records agree on all 40 signing dates and cap hits. The ending season minus the term plus one gives 2027–28 in every case. Use the date of signing, which can differ from the date a club publishes the news. No additional contiguous extension was established for December 28–30.

Seven records with extensions have AHL source rows. These annual amounts belong only to 2026–27. The six lower rates apply to new complete supplied starts. None is carried forward to an extension.

| Player and current terms | AHL rate (USD) |
| --- | ---: |
| [Tristan Luneau](https://puckpedia.com/signing/8588) | 82,500 |
| [Sandis Vilmanis](https://puckpedia.com/player/sandis-vilmanis/contracts) | 82,500 |
| [Zach Metsa](https://puckpedia.com/player/zach-metsa/contracts) | 300,000 |
| [Artem Duda](https://puckpedia.com/signing/9255) | 82,500 |
| [Jared Wright](https://puckpedia.com/signing/9629) | 82,500 |
| [Alex Gagne](https://puckpedia.com/signing/10093) | 85,000 |
| [Jack St. Ivany](https://puckpedia.com/signing/8860) | 850,000 |

St. Ivany already receives the full amount. For Wright, [CapWages](https://capwages.com/players/jared-wright) shows the existing $942,500 current cap charge while [PuckPedia](https://puckpedia.com/signing/9629) shows a $905,000 cap hit and $942,500 cash. Both show $82,500 in the minors. Leave the disputed NHL amount unchanged. [Duda's extension](https://www.nhl.com/news/utah-signs-defenseman-artem-duda-to-two-year-extension-release-10-23-26) changes from two-way to one-way. The game has no annual pay-structure schedule for a single extension. No flat future affiliate rate was inferred.

## Repeat the refresh

1. Check the dates since this cutoff, overlapping the previous day. Record recalls, returns, effective contract seasons and conflicting reports against club and affiliate notices. A placement on waivers or absence from a roster alone never establishes a change of club.
2. In `openingRefresh2026.mts`, keep one final assignment per exact original id, date of birth and organization. Add an absent signed player only with confirmed identity, pay and term. If a future deal begins immediately after the active deal, record its sources and dates in `openingExtensions2026.mts` and update its signed-date test cutoff. A trade needs separate verification of rights, picks, retention and contract continuity.
3. Update this ledger, count changes and the displayed cutoff. Run `node --test tests/js/openingRefresh.test.cjs tests/js/m32.test.cjs tests/js/m33Extensions.test.cjs tests/js/openingPayroll.test.cjs`. The refresh test builds disposable tables, runs the same importer as the game at seeds 26 and 11879, checks both levels and every extension, then serializes and validates the result. A missing baseline identity disables the overlay. No loader or save migration applies these inputs to an existing career.
