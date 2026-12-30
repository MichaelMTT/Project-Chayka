# UI rework

Branch `michael/ui-rework`, December 30, 2026. Not merged.

## What changed

- Look: `night.css` and `fonts.css` over the older styles, new tokens in `styles/blue-line-design.css`. Archivo replaces Manrope and Barlow in the game.
- Shell: grouped navigation with icons, a bar with the record, the date, search with faces, a bell and one large button for the next step.
- Home: the next game with the best player of each club, awards race beside the standings, the inbox and the club.
- League, Awards: every race with its leader and the ten closest players. `awardsNow` takes its winners from the same lists.
- Alerts: up to four after simulating, urgent ones first.
- Champions page after the final, also when the user's club was out. The bracket shows the champion.
- Trade desk: proposal in the middle, a menu of logos, filters for age, contract and order, the lineup rank at the other club, and the reason beside a trade that cannot be made. Conditional picks have their own tab.
- Game: the home logo at centre ice with the short name when there is no logo, a larger goal card, and the box score at the end.

## Checked

- Screenshots of every page at 1024×768, 1280×720 without art, 1440×900 and 1920×1080, from a January save. Playoffs, the last day of the playoffs and the day after at 1440×900 and 1024×768. No console errors.
- Tab order, visible focus, and Ctrl K on Home and Roster.
- New tests in `tests/js/alerts.test.cjs`. The other test files are unchanged.

## Not done

- Line presets and locks (#203) and line familiarity (#204) need rules in `franchise/` first.
- Trades show a rank by overall. They do not say how a player fits a role or a system.
- Not tried with a screen reader, on a real tester's computer, or in the packaged app.
- The Analytics charts and the text on Staff and Owner keep their earlier layout.
