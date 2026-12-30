# League and franchise records (#257)

Open League > History > Records. Choose League or a franchise, Regular season or Playoffs, then Game, Season or Career. A club record belongs to the club represented in that game. League totals include all clubs. The game view keeps goals, assists, points and goalie saves. Season and career views keep scoring, goalie wins and individual shutouts. Games played is a career category. Each list retains the first three places including ties.

## What the save knows

New careers start with no historical NHL baseline. The book tracks completed main-league games only. AHL, exhibition and international games have separate statistics. Replaying a recording does not file another result. Regular-season career milestones cover appearances, scoring, wins and shutouts. No streak is inferred from gaps in the archive.

Earlier saves use retained league lines and retired career totals, prior franchise marks and service totals, plus current regular-season scoring and winning goalies where the game results identify them. Earlier individual game records, some season lines, franchise appearances, shutouts and playoff splits may be unavailable. A player's last team never receives a whole traded season by assumption. The partial-history label marks this limitation. An older save gets no retroactive messages.

## Significant events

The book updates on every final. The latest 256 highlights are stored with the career. Individual games qualify for a tied or broken prior high at three goals, four assists, five points or 40 saves. For season and career categories, highlights compare against earlier seasons, avoiding a message on each extension. Games played uses milestones to avoid mass ties. The club inbox groups its highlights. Social uses the existing dated schedule, game limits and account limits. Some stories can fall outside the feed. Restoring an older backup restores that timeline alone.

## Reproduce

Run node --test tests/js/recordBook.test.cjs tests/js/socialRecords.test.cjs for the isolated fixtures. After npm run build:game run Electron with tests/electron/recordBook.cjs. It generates a disposable eight-team league with one retained prior player line. It exercises the 100th appearance, both scopes, all three spans, a playoff empty state, Social, and a narrow view at 125% zoom. It prints the temporary screenshot directory.
