# Opening free agents, December 30, 2026

For the complete 32-club supplied 2026 NHL start, five local identities have evidence of unrestricted status. This is a partial list. The [NHL free agent tracker](https://www.nhl.com/news/free-agency-signings-nhl-2026-27) establishes Group 3 status for the three Detroit players. Its December 4 list alone is insufficient because it misses some subsequent or separately recorded signings. The linked individual contract records explicitly identify each player as unrestricted and match the date of birth.

| Local ID | Player                                                               | Birth date | Additional evidence                                                                                                                          |
| -------- | -------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 6399     | [James van Riemsdyk](https://puckpedia.com/player/james-vanriemsdyk) | 1989-05-04 | [December report on unsigned players](https://www.hockeyfeed.com/nhl-news/top-3-free-agents-still-unsigned-in-the-month-of-december)         |
| 6736     | [Travis Hamonic](https://puckpedia.com/player/travis-hamonic)        | 1990-08-16 | NHL Group 3, Detroit                                                                                                                         |
| 7552     | [Austin Watson](https://puckpedia.com/player/austin-watson)          | 1992-01-13 | [Grand Rapids free agent tracker](https://griffinshockey.com/news/griffins-roster-alumni-tracker-2026)                                       |
| 8839     | [Tanner Pearson](https://puckpedia.com/player/tanner-pearson)        | 1992-08-10 | [November 19 unsigned report](https://ca.sports.yahoo.com/news/former-sabres-forward-still-remains-122941754.html), 2025-26 contract expired |
| 10832    | [Jonathan Drouin](https://puckpedia.com/player/JONATHAN-DROUIN)      | 1995-03-28 | [Blues buyout process](https://www.nhl.com/blues/news/blues-make-qualifying-offers-to-2-rfas) and the December unsigned report above         |

The game uses the configured start calendar, including preseason, with the [December roster snapshot](opening-dec30.md). These are public status checks, without a guarantee of medical fitness, interest in returning or actual salary demands. The local rows supply the player identities and existing portraits. Opening ratings without supplied values and all contract asks are simulated. The Available board can filter to real identities, including other players who become free through play.

Blank teams, missing terms, waivers, absent roster rows and expired contracts establish no eligibility on their own. The dated list requires matching local ID, normalized name and birth date. Conflicts such as another assignment, duplicate identities, restricted status and recorded rights block import. An explicit local UFA declaration remains independent of the dated list. Older careers do not acquire new players on load.

Examples excluded from these additions include Evander Kane (KHL agreement reported in the December article), [David Perron](https://www.nhl.com/news/dallas-stars-sign-forward-david-perron-to-one-year-850-000-contract) (signed) and [Patrik Laine](https://thehockeynews.com/nhl/montreal-canadiens/latest-news/ex-canadiens-patrik-laine-reveals-more-bad-injury-news) (UFA recovering from surgery, without a supported return date).

## Checks

Run `node --test tests/js/openingRefresh.test.cjs tests/js/post100Market.test.cjs tests/js/art.test.cjs`. The synthetic roster exercises eligibility, conflicting rows, partial imports, older rules and reload. On the supplied December folder with seed 47, 96 generated free agents remain alongside five real players with local portrait references. Open Free agents → Available → Real players, open each profile, go Back and choose Show all. Everyone also offers name search.
