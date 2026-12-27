# Known issues

What is missing or unverified in the game.

## Open bugs

- **The roster assistant waives good players** and signs weaker ones. Session M17.
- **Goalies hardly rest.** The user's starter plays up to 82 games, others 67 to 70. Session M18.
- **Too many shots and saves.** 70 shots and .916, against 56 and .900 in the NHL. Session M22, see [SIMULATION_REALISM](docs/SIMULATION_REALISM.md).
- **CPU clubs trade their stars too often**, and send players down without waivers. Sessions M11 and M26.
- **Every career starts with the same players.** Session M21.
- **Nobody aged 27 or older can improve** at the start of a career. Session J14.
- **Some rules are older than the NHL's of 2026–27.** Session M26, list in [LEAGUE_RULES](docs/LEAGUE_RULES.md).

All 17 complaints of the first test, with causes: [REALISM_PLAN](docs/REALISM_PLAN.md).
- **The value model gives top skaters too little credit**, defensemen most. See [PLAYER_VALUATION](docs/PLAYER_VALUATION.md).
- **Long careers grow and slow down.** About 4.4 MB after 50 seasons with 8 clubs, more with 32. See [TESTING](docs/TESTING.md).

## Limits

- **Roster files exported from a career** leave clauses out.
- **Careers made in Blue Line** do not appear by themselves. Export them there and import the file here.
- **Only your club has finances.** Other clubs keep to the cap and never run out of money. Owner goals use the lineup you have when camp opens, so an unfinished roster gets easier ones. See [FINANCES](docs/FINANCES.md).
- **Injured reserve** is worked out from the injury length. You cannot place a player on it by hand.
- **Clubs dress few players under 22.** Rounds 3 to 7 hold 27 to 29% of roster places, about as in NHL 27. Numbers are in [LEAGUE_BEHAVIOUR](docs/LEAGUE_BEHAVIOUR.md).

## Not tested

- The installer was tried by hand for 0.1.0 only.
- A whole season played by a person without the assistant.
- Windows on ARM, macOS and Linux.
- Screen readers. Keyboard use was only tried in parts.
