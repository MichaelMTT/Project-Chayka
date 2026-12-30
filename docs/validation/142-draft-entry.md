# Draft-year entry contracts (#142, #170)

## Rule and game choice

The [NHLPA 2026 CBA](https://www.nhlpa.com/cba/) is the primary authority. The references below use the [published agreement](https://cdn.sanity.io/files/zkpnl5e1/production/e0beecfb9c4bc4ea7bfa2f14e9457be2ef4b2e0a.pdf).

- Article 1 defines the normal league year as July 1 through June 30. Exhibit 1, paragraph 1 uses the later of the specified July 1 and execution as the start of the standard contract. Signing and commencement can differ.
- Article 9.1(b) sets a three-year first contract for signing ages 18–21. Under 9.2, the age for this article is measured on September 15 in the calendar year of signing. A June 2027 and a July 2027 signature use the same reference date.
- Article 9.1(d) extends eligible 18- and 19-year-old contracts after fewer than ten NHL games in the first season, with an exception for players turning 20 from September 16 through December 31 that signing year. An eligible player who signed at 18 may get a second extension under its conditions. Article 13.4 uses different age and games tests for waivers. The game's firstDeal fields drive that waiver clock.
- A newly drafted player signs after this game's season has ended. The offer has no option to choose an earlier effective date. Use July 1 in the draft year, preserving the advertised playing term. This is a game convention consistent with the standard form. It does not imply that every real June signing must be future-dated. For a real example of the playing season associated with a new draft pick, see the [Wild's July 2026 announcement](https://www.nhl.com/wild/news/minnesota-wild-signs-goaltender-filip-ruzicka-to-entry-level-contract-071426).

Only the draft cohort entering the new season is affected. No extra year accrues based on games played. Full slide rules, different ELC lengths for older rookies, junior eligibility and CBA compensation ceilings remain separate. A late birthday can give a different waiver age and Article 9 age. The eleven-game waiver milestone is unchanged.

## What changed

During the draft, the player takes a contract slot immediately. The term, cap charges and retained shares start with the coming season. Current assignment is visible immediately. Payroll and its five-year projection use the same boundary. The original three-year amount is never stored as four. No new field, RNG call, engine version or schema change.

The draft year plus entry flag identifies a pending deal even in an older June save. At the first rollover only, an outgoing firstDeal season for that cohort is corrected to the effective season. Earlier draft classes roll as before. Previously completed July rollovers and historical results are never rewritten. Those saves may have already lost a year. There is insufficient evidence to infer the original bargain reliably in every career.

## Verification on base 2185197

- [Original generated report](https://github.com/MichaelMTT/Project-Chayka/issues/170#issuecomment-8195644721). Quick lab engine, seed 13480653, eight clubs, 28 games, four playoff teams, best of three, two draft rounds. Pick p385 eighth on June 26. The October 2007 birthday gives Article 9 age 19 with the late-birthday exception and waiver age 20. Signing on either side of July 1 yielded the same three-year deal ending in 2030. This is why a blanket low-games extension is the wrong remedy.
- Supplied Boston, seed 26, schema 15 checkpoint from 72c6507. Pick p1820 at 100, finish the draft, fork the same state, accept the requested $1,025,000 for three years immediately or on July 1. No intervening game. On 2185197 the June path expired in 2029 and reached July with two years, waiver season 2026 and age 18. The July path had three years, season 2027 and age 19. With this fix both retain three years through June 2030 and start at 19 in 2027, including a June save/reload. The unrelated p6 extension activates at five years.
- Run `node --test tests/js/draftEntry.test.cjs tests/js/unsignedPicks.test.cjs tests/js/m26.test.cjs tests/js/m33Extensions.test.cjs tests/js/payrollPlanner.test.cjs tests/js/testerMarket.test.cjs tests/js/openingPayroll.test.cjs tests/js/pastTrades.test.cjs tests/js/salaryCap.test.cjs`. These tests include retained transfers, buyouts, the five-year horizon, legacy saves, waiver age boundaries and deterministic news of moves. The draft fixture uses the lab engine, with no game between signing and rollover. The former one-year expiry test expected a new pick to expire days after signing. It now verifies that the first July starts the term and keeps all restricted-rights checks at the following July.

## Outstanding opening evidence

The [M32 source notes](M32.md), [M33 audit](M33.md), [row ledger](M33-active.csv) and [dated extension sources](../../src/renderer/sim/franchise/openingExtensions2026.mts) are separate from draft timing. The seed 26 opening audit still checks 89 restored charges, 33 exclusions across 22 clubs and Boston seven expiring instead of nine.

Of 1,551 ledger rows, 1,043 matched both active charge and expiry, 245 have no published hit and 263 are unmatched with unknown expiry in the comparison. All 263 lack a linked chart ID in this file. Joining those rows to opening2026 by exact key and club gives 119 NHL, 12 reserve and 132 affiliate rows. All have existing salary and term inputs. Four also have a separately sourced future extension. Those extensions do not prove the current deal. The 245 no-hit rows include unsigned depth and differ from the 135 simulated amounts among 1,441 signed players.

For each outstanding row, seek dated primary evidence linking player and club, effective season, remaining term, expiry, cap hit, base cash, bonuses, NHL and minor rates, reserve treatment and retained shares with payer and duration. Mark undisclosed fields unknown. For example, a team release confirming term alone cannot validate cash and annual cap charges.

43 of the unmatched rows belong to the five clubs with simulated opening credits. The adjustments are Florida −$665,714, Toronto −$1,780,382, New Jersey −$223,182, NY Rangers −$1,868,413 and Vegas −$8,558,329. They reconcile game assignments against the opening ceiling. Dated assignments, reserve eligibility and relief, retained obligations, buyouts, overages and actual payroll schedules are still needed to justify replacements. No imported amount or opening credit changed. Keep #142 open.
