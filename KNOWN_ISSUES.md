# Known issues

What is missing or unverified in the game.

## Open bugs

- **Real lineups score too much.** 6.5 goals a game instead of 6.1. Real players have flat attributes, and their goalies are weaker. Session M1.
- **Abilities of real players are mostly luck.** Session J2.
- **Seven tactics have no measurable effect**, and Shoot on sight is always best. Sessions M3 to M7.
- **Too few late picks.** After 21 seasons picks from round 3 on hold about 22% of roster places instead of 30%. See [LEAGUE_BEHAVIOUR](docs/LEAGUE_BEHAVIOUR.md).
- **The value model gives top skaters too little credit**, defenders most. See [PLAYER_VALUATION](docs/PLAYER_VALUATION.md).
- **Long careers grow and slow down.** About 4.4 MB after 50 seasons with 8 clubs, more with 32. See [TESTING](docs/TESTING.md).

## Limits

- **Roster files exported from a career** leave clauses out.
- **Careers made in Blue Line** do not appear by themselves. Export them there and import the file here.
- **Only your club has finances.** Other clubs keep to the cap and never run out of money. Owner goals use the lineup you have when camp opens, so an unfinished roster gets easier ones. See [FINANCES](docs/FINANCES.md).
- **The assistant finishes your draft** by the scouts' order, not by your shortlist.
- **Injured reserve** is worked out from the injury length. You cannot place a player on it by hand.
- **Later draft rounds** produce too few regulars, and clubs dress few players under 22. Numbers are in [LEAGUE_BEHAVIOUR](docs/LEAGUE_BEHAVIOUR.md).

## Not tested

- The installer was tried by hand for 0.1.0 only.
- A whole season of 0.5.2 played by a person.
- Windows on ARM, macOS and Linux.
- Screen readers. Keyboard use was only tried in parts.
