# Scenarios

## Built: starts with a goal (J12)

New career offers three scenarios beside the user's own rules. They play by today's rules and do not claim to be history. The rules are in `franchise/scenarios.mts`.

| Scenario | How it starts | Goal |
| --- | --- | --- |
| From the bottom | The weakest club in the league | Reach the conference finals within three seasons |
| One last run | The oldest of the eight best clubs. Its first-round picks for three years belong to others | Win the title within two seasons |
| Eight clubs | A league of 8, 4 in the playoffs, and the third weakest club | Win the title within three seasons |

- The league is made the usual way, for invented clubs and for those of the art folder. Then the club is chosen by `strength`, and One last run gives the picks away. The same seed gives the same start.
- The goal is judged after each final until it is met or the time is up, once. The career goes on.
- A career keeps it in the optional field `scenario`. A career without it has no goal, and so has one with a scenario this version does not know.
- A roster file of the user's cannot be used with a scenario.

### How often a club nobody manages meets the goal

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
- **Impatient owner**: see below.

### A finding for Michael (`office.mts`)

An owner's trust rises even when a club gets worse, because the place asked for follows the club down. One unmanaged club finished 24th and then 32nd of 32 while trust went from 62 to 92. An owner scenario needs this looked at first.

## Not built: other eras

Planned for after M16: start in another era, with its number of clubs, schedule, points, overtime, roster and contract rules.

What exists already: a career can start in any year from 1950, with 8 to 32 clubs, its own cap and draft length, and a roster file of the user's. The engine always plays today's rules.

Data must come from the user or an open licence. Missing statistics are left out or marked as low confidence, never invented.
