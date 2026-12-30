# Optional ability explanations for a selected play (#160)

Local handoff for the viewer owner. No viewer, engine, contract, recording or digest changes. The user cannot see these notes until the viewer calls the helper.

Use `abilityNote(open, userClub, event)` from `src/renderer/sim/match/abilityNote.mts` only on demand for one visible play. Supply the real open career game from the store, the user's club ID for that league view and the original event object returned by `match.events()`. Hide the explanation affordance when the helper returns undefined. An accessible details toggle beside a selected instant replay can keep the play list quiet. Recompute as the viewer seeks. Leave shared play text, spoken event announcements and historical Moments unchanged. No setup lookup from the current roster after a trade.

## Supported evidence

- Live 0.29.0, blocked shot. The event's other player is the successful blocker. In live.fire, the skater has already met the shooting-lane and distance requirements when Shot blocker adds to the blocking threshold. Do not claim it moved the skater into the lane or caused the block.
- Live 0.29.0, saved shot. The event's other player is the goalie. In live.flyShot every save leads to a cover check with the Smother modifier. Do not credit the save itself to Smother or claim a cover happened.
- No inferred badge for faceoff outcomes, passes, xG or generic shot types. No numeric tiers or ratings. The test observes the actual ability reads for a controlled game. It also tests spectator, demo, off-team, archive, version, stale-event and visibility guards.
- Reopened archives have no stored ownership provenance. They stay silent, including 0.29.0. Any future engine must be checked independently before allowing its events.

## Evidence on 9378c12

Run `node --test tests/js/abilityNote.test.cjs`. The controller case verifies hiding the note through rewind and the lead-in to instant replay, then showing it again on the play without changing events or report.

Using the six existing 0.29.0 fixture setups and logs as simulated live contexts, querying the defending side only, 169 of 310 saved shots and 22 of 166 blocked shots qualified. Zero qualified in recorded mode. One setup qualified on every save, so avoid automatic feed messages. These are coverage counts, not estimates of ability strength. No native UI presentation was exercised.
