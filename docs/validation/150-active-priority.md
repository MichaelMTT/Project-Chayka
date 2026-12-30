# Active priorities on Scout rankings

Based on 4589fc27d09a2a3796d0662746c39075cf9b998a. The paired checks used 346be82c2f015e6e9d766740ae44767566f66c39 and the earlier draft logic in 9378c123099132738943df069c0663c894610e82. The intervening portrait integration left the draft logic unchanged.

## Reproduced mismatch

Seed 4102, eight clubs, 28 games configured and 55 scout days. Defence ranks seventh now and fifth in three years. Goaltending ranks eighth at both dates. Prospects marks only the projected shortage. Scout rankings gives both positions a priority until selected. Both filters previously said “You are thin here” and described a future shortage.

The rankings filter now says “Active draft priority” and explains when the priority clears. Its predicate and underlying scores are unchanged. After building, run Electron with `tests/electron/draftNeeds.cjs`. The native test failed on the old wording, then passed on all 36 matching identities. It uses the current Scouting & Draft and Scout rankings labels. The six sizes run from 1024×768 to 5120×1440. Thirty focused tests passed alongside TypeScript, formatting and Vite.

## Paired draft evidence

Generated pools only. For each seed, open the draft, transfer the first pick to a different CPU club and use the same roster, order and prospects for both revisions. For the stronger staff scenario give each prospect one synthetic observation of quality 90 with 95 coverage. Clear the shortlist for the paired seven-round runs. Compare each CPU decision with the best remaining private grade at that turn using the existing 62% projected and 38% current grade weights and three-point goalie discount. Recompute priority from public depth and track positions already taken by that owner.

| Measure | 8 clubs, seeds 4100–4115 | 32 clubs, seeds 5100–5103 |
| --- | ---: | ---: |
| Draft pools | 16 | 4 |
| Total picks per revision | 896 | 896 |
| CPU picks | 787 | 868 |
| Priority changed best remaining selection | 21 | 21 |
| Maximum private grade surrendered | 0.987 | 0.959 |
| Best prospect ahead by over 1.5, always selected | 290 | 331 |
| Same exact slot as earlier revision | 756 | 740 |
| Same first-round membership as earlier revision | 125/128 | 125/128 |
| Media matched first-round membership | 78/128 | 77/128 |
| Strong staff matched first-round membership | 97/128 | 94/128 |
| Media matched exact slot | 14/128 | 3/128 |
| Strong staff matched exact slot | 19/128 | 4/128 |

Of 1,655 CPU choices, 1,404 used moderate confidence and 251 low. First-look CPU confidence cannot reach High with the present 85 coverage rule. No pick used a second bonus for the same position and owner. A contender versus rebuilder rescore changed 38 choices with the same players available. No duplicate picks, contract changes or RNG drift occurred. The eight-club sample shifted one winger to a centre across all rounds. The 32-club totals stayed at 180 centres, 302 wingers, 320 defenders and 94 goalies.

The old media board changed in eight of twenty pools when only user scout quality changed. The new board never changed even after adding private observations and a shortlist. Each actual first selection respected transferred ownership and ignored that private shortlist. Moving the same pick to the user stopped automatic progression and allowed a manual choice over the list.

This is an opening-pool comparison with synthetic scouting inputs. Exact slots remain uncertain. Strong staff helped identify first-round members in this sample. The tests do not estimate career outcomes, real-league selection probabilities, prospect graduation, star retention or multi-season payrolls. Reserve those checks for the separate #164 and #1 benchmarks.
