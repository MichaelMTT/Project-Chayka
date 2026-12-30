# Best lines and recovery (#195)

Base revision `6735de77ff4abc80e0495a93ee908cc1a9093d75` has the same lineup code as beta.38. Use `node --test tests/js/rosterAssistant.test.cjs tests/js/gameScreen.test.cjs` for the 22 focused checks.

## Reproduction and decisions

- In a generated eight-club league (seed 195, NOR, schema 13, 28 games), give the first LW overall 95 and faceoffs 30, and the first C overall 82 and faceoffs 90. The previous position scores of 87 and 82 put the wing at centre. The revised first line keeps the wing at LW and the centre at C. The regression also covers secondary centres and depth.
- Use the existing positional rating, which already includes faceoffs and an off-position cost. For C only, deduct three points per ten that faceoffs trail that rating, plus one for a non-primary centre. These are lineup preferences, not measured NHL coefficients. Choose each line in order, reserving listed centres for later lines. The same ranking breaks ties after promises and positional group in injury cover. No change to player ratings, match engines or replay formats.
- On 160 generated opening rosters (32 clubs each, seeds 1, 2, 3, 4 and 195), compare the base and new selectors on each identical roster. Of 640 centre slots, 23 previously had neither C position listed, including 12 with faceoffs under 70. The revised count was zero. All 160 revised sheets passed lineProblems. This sample uses generated players only.
- Best lines used to save the injury replacement as permanent. It now leaves the existing lines field null so the assistant picks from available players whenever a sheet is needed, including after a trade or roster plan. Editing saves a concrete lineup. Earlier saved lineups keep their existing spots and temporary cover. The separate long-simulation permission for recalls and assignments is unchanged.
- The revised lineups exposed an undercount in the existing game-screen check across games 900–915. During a change, two units can each have two skaters on the ice. The assistant now counts each qualifying unit once per chance and still counts the chance itself only once.

## Recovery check

With the unmodified generated roster for seed 195, mark the first centre hurt until October 8, 2026. On October 7 choose Best lines. Save, close the career and continue. Advance one day with no other roster change. The centre returns to line one. Repeat with an explicit edit during the absence and the saved selection stays. The tests reopen through checkLeague and check all units plus 20 distinct dressed players.

The built renderer was also exercised in jsdom with fake IndexedDB. Continue → Roster → Lines → Best lines → Save → Settings → Close career → Continue preserved automatic selection. Advancing one day restored Jared Fitzgerald in place of Juraj Durica. A manual centre swap to Olli Nieminen persisted across a second save and reopen. This checks controls and persistence only. Native Electron could not create its single-instance socket on this Linux host. Windows layout, supplied rosters, tester saves and a packaged beta remain unchecked.
