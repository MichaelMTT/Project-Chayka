# Scenarios

## Built: starts with a goal (J12)

New career offers three scenarios beside the user's own rules. They play by today's rules and do not claim to be history. Three more came later, see below. The rules are in `franchise/scenarios.mts`.

| Scenario | How it starts | Goal |
| --- | --- | --- |
| From the bottom | The weakest club in the league | Reach the conference finals within three seasons |
| One last run | The oldest of the eight best clubs. Its first-round picks for three years belong to others | Win the championship within two seasons |
| Eight clubs | A league of 8, 4 in the playoffs, and the third weakest club | Win the championship within three seasons |

- The league is made the usual way, for invented clubs and for those of the art folder. Then the club is chosen by `strength`, and One last run gives the picks away. The same seed gives the same start.
- The goal is judged after each championship final until it is met or the time is up, once. The career goes on.
- A career keeps it in the optional field `scenario`. A career without it has no goal, and so has one with a scenario this version does not know.
- A roster file of the user's cannot be used with a scenario.

### How often a club nobody runs meets the goal

The score-only stand-in, without affiliate games. The assistant only filled the roster and drafted. This is what happens if the user does nothing, not how hard a scenario is to play.

| Scenario | Seeds | Invented players | NHL rosters |
| --- | --- | --- | --- |
| From the bottom | 33 to 48 | 1 of 16 | 0 of 16 |
| One last run | 1 to 16 | 2 of 16 | 1 of 16 |
| Eight clubs | 17 to 32 | 2 of 16 | 0 of 16 |

The limit was 2 of 16. The first goals missed it with NHL rosters: making the playoffs from the bottom 5 of 16, winning one round 7 of 16, and Eight clubs with a club from the middle 3 of 16. Each change was measured on new seeds.

With NHL rosters the club hardly depends on the seed. From the bottom gave Seattle and One last run Colorado for each of three seeds, and Eight clubs gave Buffalo in the one start looked at. Seattle also had the lowest average points of all clubs over 12 seasons, but finished anywhere from 15th to 32nd.

### Tried and left out

- **Against the cap**, 99% of it spent: 8 of 8 clubs still made the playoffs.
- **Half a season**, 48 games: a setting, not a task.
- **Weaker goals**: see the numbers above.

## Built: an impatient owner (J12, after issue 64)

You take over the eighth weakest club with 25 trust. The goal is 75 within three seasons. It had to wait because trust used to rise while a club fell. That is fixed in `office.mts`, see [FINANCES](FINANCES.md).

## Built: rules by era (M16) and two eras (J12)

`Config.overtime` says what happens to a regular-season game that is tied after 60 minutes. A career without it plays today's rule. The rules are in `franchise/eras.mts`, and each is a choice under Your own rules.

| Rule | A loss in overtime | The NHL played it |
| --- | --- | --- |
| 3 on 3, then a shootout | 1 point | since 2015–16 |
| 4 on 4, then a shootout | 1 point | 2005–06 to 2014–15 |
| 4 on 4, then a tie | 1 point | before 2005–06. The first season was not confirmed |
| 5 on 5, then a tie | nothing | from 1983–84 |
| A tie, without overtime | | from 1942 to 1983 |

A tie is one point for each club. The standings then have a column T. The affiliate league follows the rule of the league, the world juniors and the leagues abroad do not. The playoffs always go on until a goal.

| Start | From the season | Club and goal |
| --- | --- | --- |
| 1972–73 rules | 16 clubs, 78 games, 8 in the playoffs, ties without overtime | The third weakest. The championship within three seasons |
| 1992–93 rules | 24 clubs, 84 games, 16 in the playoffs, 5 on 5 and then a tie | The weakest. The championship within three seasons |

Clubs and games: [1972–73](https://en.wikipedia.org/wiki/1972%E2%80%9373_NHL_season), [1992–93](https://en.wikipedia.org/wiki/1992%E2%80%9393_NHL_season). Overtime: [history of the rule](https://en.wikipedia.org/wiki/Overtime_(ice_hockey)).

**Not from the season:** clubs and players are invented, also when a picture folder is there. How many goals fall, conferences, dates, salary cap, contracts, roster size and seven draft rounds are today's. The NHL had no salary cap then. A career needs one, because the other clubs plan with it.

### Do today's rules give the same results as before?

Yes. 60 games on the live engine and two careers of 8 and 32 clubs into the summer of 2027 are the same to the last digit before and after the change.

200 games on the live engine, the same seeds for each rule. 34 of them were tied after 60 minutes:

| Rule | Overtime goal | Shootout | Tie | Goals a game |
| --- | --- | --- | --- | --- |
| 3 on 3, then a shootout | 23 | 11 | | 5.82 |
| 4 on 4, then a shootout | 10 | 24 | | 5.75 |
| 4 on 4, then a tie | 10 | | 24 | 5.75 |
| 5 on 5, then a tie | 11 | | 23 | 5.75 |
| A tie | | | 34 | 5.70 |

### How often a club nobody runs meets the new goals

Counted as above.

| Scenario | Seeds | Invented players | NHL rosters |
| --- | --- | --- | --- |
| Impatient owner | 65 to 80 | 2 of 16 | 0 of 8, seeds 65 to 72 |
| 1972–73 rules | 49 to 64 | 1 of 16 | always invented |
| 1992–93 rules | 81 to 96 | 0 of 16 | always invented |

With the third weakest club, 1992–93 rules gave 3 of 16 on seeds 49 to 64, over the limit of 2.

## Not built

- The original six and other sizes than 8, 16, 24 and 32 clubs, and more than seven draft rounds.
- A league without a salary cap, older contract and free agency rules, and the scoring of an era.
- Real clubs and players of a season. The data must come from the user or an open licence. Missing statistics are left out or marked as low confidence, never invented.
