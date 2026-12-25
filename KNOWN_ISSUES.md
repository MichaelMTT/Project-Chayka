# Known issues

What is missing or unverified in the game. The save tools have [their own list](docs/companion/KNOWN_ISSUES.md).

## Open bugs

- **BL-001 Ratings are too close together.** Fourth lines average 75.8 and first lines 86.1. The targets are 77 and 88 or more. See [SIMULATION_REALISM](docs/SIMULATION_REALISM.md).
- **BL-002 Missing prospects.** Not investigated yet. The game's own prospects are original, so this affects imported rosters and the save tools.
- **Good players without a club.** After about 20 seasons a few players rated 80 or more, now and then one above 90, start a season unsigned. Clubs are at the cap and do not make room for them. Planned for 0.2.1, see [SIMULATION_REALISM](docs/SIMULATION_REALISM.md).
- **Goalie value is mostly luck** within a season. See [PLAYER_VALUATION](docs/PLAYER_VALUATION.md).
- **Long careers grow and slow down.** About 0.2 MB a season with 8 clubs, more with 32. See [TESTING](docs/TESTING.md).

## Limits

- **Extra attacker.** The engine chooses who comes on when the goalie is pulled. There is no unit to set.
- **Penalties drawn** are not recorded, so the value model only counts penalties taken.
- **Clause lists from NHL 27 saves** are not in the save as far as is known. Such clauses show the size of the list and ask the player every time.
- **Roster files exported from a career** leave clauses out.
- **Careers made in Blue Line** do not appear by themselves. Export them there and import the file here.
- **Injured reserve** is worked out from the injury length. You cannot place a player on it by hand.
- **Later draft rounds** produce too few regulars, and clubs dress few players under 22. Numbers are in [LEAGUE_BEHAVIOUR](docs/LEAGUE_BEHAVIOUR.md).

## Not tested

- Nobody has clicked through the installer. Its contents were unpacked and that copy was played by a script.
- Windows on ARM, macOS and Linux.
- Screen readers. Keyboard use was only tried in parts.
