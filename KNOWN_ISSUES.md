# Known issues

See the [handoff audit](docs/validation/2026-12-28-handoff.md) for the tested builds. Reproduce reports on their original build before treating them as current regressions.

## Reproduced or still open

- **Toronto playoff shots.** The reported 52–13 shot split in a 2033 Toronto loss to Chicago remains unverified without the original career and game seed. See the [simulated matchup samples](docs/validation/toronto-playoff-shots.json).

- **Opening payroll and picks.** Five clubs use estimated opening balances. Independent verification of 263 active deals is still pending. The [M51 audit](docs/validation/M51.md) identifies 20 picks with unresolved conditions. The last verified owner drafts with each one and cannot trade it.
- **Updates.** Connection errors still mention private repository access. Verify device login, interrupted updates and recovery on an installed Windows build. Signing and asset clearance remain open.
- **[BL-001](https://github.com/MichaelMTT/Project-Chayka/issues/1).** Opening line averages are near target. Long-run talent supply and trade balance still require validation.

## Earlier reports

The [first 17 reports](docs/REALISM_PLAN.md) include goalie workload, shooting, CPU star trades and waivers, opening variation, progression beyond age 27 and league rules. M18, M22, M11, M26, M21 and J14 changed these systems. Retest on current seeds before reusing those historic numbers. Keep [league differences](docs/LEAGUE_RULES.md) visible.

- **The value model gives top skaters too little credit**, defensemen most. See [PLAYER_VALUATION](docs/PLAYER_VALUATION.md).
- **Long careers grow and slow down.** About 4.4 MB after 50 seasons with 8 clubs, more with 32. See [TESTING](docs/TESTING.md).

## Limits

- **Roster files exported from a career** leave clauses out.
- **Careers made in Blue Line** do not appear by themselves. Export them there and import the file here.
- **Only your club has finances.** Other clubs keep to the cap and never run out of money. See [FINANCES](docs/FINANCES.md).
- **Injured reserve** is worked out from the injury length. You cannot place a player on it by hand.
- **Clubs dress few players under 22.** Rounds 3 to 7 hold 27 to 29% of roster places, about as in NHL 27. Numbers are in [LEAGUE_BEHAVIOUR](docs/LEAGUE_BEHAVIOUR.md).

## Not tested

- A current manual install and account-connected upgrade. Automated release smoke covers the extracted installer.
- A whole season played by a person without the assistant.
- Windows on ARM, macOS and Linux.
- Screen readers. Keyboard use was only tried in parts.

## Electron tests that fail on main

`keyboardSummer`, `draftShortlist`, `liveLines` and `abilityUI` fail at 885bbba without the UI overhaul. `keyboardSummer` stops at 2027-09-19 in free agency. `draftShortlist` finds the Position filter where it expects the first prospect.

## Career interface checks

The [career audit](docs/validation/176-177-career-audit.md) records #176 and #177. The reported blank window remains unconfirmed. Nested tabs, assistive technology and restoring a backup still need checks.
