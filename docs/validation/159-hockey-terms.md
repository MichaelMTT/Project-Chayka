# Hockey wording checks (#159)

Baseline 8dd4efbf, after #251. This pass covers the franchise renderer. It leaves career keys, saved modes, transaction logic, coaching systems and historical recordings unchanged.

- Scenario rankings show the top 12 players on the selected team. Owner goals describe the owner’s plan, including patience and spending.
- Trade requests mean the player asked for a trade. Being on another team’s trade block only means the team will listen to offers. The trade history heading now reads Teams.
- Pro scouting shows Team and Last scouted. The report uses the latest viewing date and the number of looks, alongside the separate report age.
- The full-game setting retains the Full match key. The wording test allows that literal only in the playback mapping and controller and asserts the Full game label. Hockey uses of club, matching offer sheets and line matching remain valid.

## Evidence

Hidden Electron, 1440 × 900, disposable saves, no external art. Compared scenario creation, Owner goals, Build trade, Offers, Trade history, Pro scouting, Systems and Team news before and after. The scenario generates a new fictional roster on each launch. The other pages used the same December 6 Boston fixture. All eight pairs had zero window overflow and no renderer errors.

Checked an explicit player request in a disposable fixture, activated the filter and inspected the tooltip. Checked the Offers table accessible name and requested a scouting report. Opened a saved game from the ticker and verified the replay dropdown’s stored key and visible name. This was a wording check, not a new replay event or season lifecycle sweep.

Run node --test tests/js/shownTexts.test.cjs and the repository type and formatting checks. The static scan excludes frozen engines and the separate career app. No claim of complete coverage of dynamically generated messages.
