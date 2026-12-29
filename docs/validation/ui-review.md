# Career interface review

Source review of main 5539ee2 for #176 and #177. This is a checklist for the interactive audit, not a completed visual test. Run alongside #170. The tester market changes in #173 need a separate pass once integrated.

## First fix the playoff ending

The user can win or lose without understanding what happened or where to go. In src/renderer/sim, franchise/season.mts already settles each series, sends news and closes the season. franchise/recap.mts summarizes games and the champion. ui/store.ts allows recaps to be disabled. pages/Home.tsx shows series context tied to a game. A renderer crash has not been established.

Give the result a place on Home independent of recap preferences. Use the completed series and decisive game, showing the final score separately from the series tally. Keep a link to SeriesPage and the bracket. Check these paths after recording a watched game and after simulation.

| Outcome | What the player should see | Next action |
| --- | --- | --- |
| Advance | Round won, next opponent or the unresolved pairing | View bracket or preview next game |
| Eliminated | Round reached and club that advanced | Follow remaining series or advance to next event |
| Lose final | Runner-up, champion and deciding game | Review season |
| Win final | Championship, opponent, series record and awards once available | Review run and continue to next milestone |

Test a sweep, a deciding game, another series still playing, a multi-day advance, reloading, and replaying the last game. No repeated rewards, future results during playback, or interruption on unrelated series. See #176 for regression requirements.

## Interactive pass for #177

The window-height check in src/main/chayka-smoke.cjs covers the 14 landing pages. It can pass even when an action is clipped inside a panel. Inventory every tab and detail view on the tested build. Mark each case passed, failed or blocked with the reason. Attach build, seed, date, steps, console output and a screenshot for each failure.

| Area | Exercise | Failure to look for |
| --- | --- | --- |
| Start, scenarios, settings | Create, import, resume, restore backup, change display options | Lost choices, unclear recovery |
| Home, Inbox, Calendar | Advance across deadlines and phase changes, open news and return | Stale action, lost context, no next step |
| Preview, game, recap, series | Watch, coach, replay, record, skip, return | Spoiler, duplicate result, missing outcome |
| Roster, lines, player and club cards | Swap, scratch, assign letters, recall, return to filtered list | Hidden controls, missing focus, wrong club |
| Contracts, agents, transactions | Full roster and contract book, blocked trade, waiver and RFA windows | No reason or legal alternative shown |
| Scouting, draft boards and room | Compare uncertain prospects, trade picks, expire clock | Hidden ratings exposed, stale owner |
| League, history, world, analytics | Empty league, ties, postseason, long careers | Wrong season, clipped stats, unexplained empty list |
| Staff, finances, owner | Budget limit, expiring staff, review after final | Conflicting totals or goals |

Repeat at 1024×768, 1280×720, 1440×900 and 1920×1080 with artwork present and absent. Use keyboard alone for a full advance and return path. Check long names, empty states, scroll reach, narrow panels, visible focus and reopening a saved career. File verified defects separately from ideas.

## HLM27 comparison and proposed order

The [linked Reddit reveal](https://www.reddit.com/r/HockeyLegacyManager/comments/1vp6l58/hlm27_feature_reveal/) leads to the [developer feature list](https://hockeylegacymanager.com/hlm27-feature-reveal/). These are candidates for Chayka, subject to playtest and design review.

1. **Keep important decisions visible.** Add pinned Inbox items and a phase-sensitive shortcut on Home. Keep the main navigation stable. A pinned expired offer should link to its outcome.
2. **Remember table choices.** Extend ui/Table.tsx sorting and paging with saved column choices and a reset per view. Pilot contract cap share and expiry, then waivers and prospect filters. Preserve scouting uncertainty.
3. **Show how the roster was built.** Link a player to the draft, signing or trade that brought them in. Combine existing captain changes and trade history into a club timeline. Label missing pre-career history as unknown. Coordinate with #157.
4. **Make playoff history useful.** Derive series upsets and championship run lengths where archived results support them. Start with a link from the outcome to the existing season and awards history. Verify history storage before promising all-time rankings.
5. **Speed up navigation.** Prototype keyboard search across players, clubs and destinations with a preview. Back should restore the previous filter, scroll position and selected row.

The [HLM27 overview](https://www.hockeylegacymanager.com/hlm-27/) also describes playable minor clubs, college recruiting and promotion systems. Review independent minor-club jobs after #151 and #156. College recruiting and promotion require competition, rights and schedule design before UI work. Reuse #160 for player abilities and #161–162 for league movement. Avoid duplicating existing captain selection, retired numbers, GM history or affiliate management.
