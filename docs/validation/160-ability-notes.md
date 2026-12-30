# Optional ability explanations for a selected play (#160)

Select a play in Match Centre → Plays. An **Ability effect** disclosure appears when the selected play is visible and the match reports a supported contribution by the user's team. The normal play button still starts instant replay. The disclosure appears once playback reaches the event or returns to a later visible time. Use **Shots** to find saves and blocks.

The viewer passes the open career game, the user's club ID and the original event from `match.events()` to `abilityNote`. The player profile lists every public ability with its tier and effect under **Abilities**. Compact cards show a count beside **Full profile**. Draft prospects keep their scouting view.

The change preserves recordings, digests, spoken event announcements and the engine. Explanations use the original game setup even if a player's roster assignment changes later.

## Supported evidence

- Live 0.29.0, blocked shot. The event's other player is the successful blocker. In live.fire, the skater has already met the shooting-lane and distance requirements when Shot blocker adds to the blocking threshold. Do not claim it moved the skater into the lane or caused the block.
- Live 0.29.0, saved shot. The event's other player is the goalie. In live.flyShot every save leads to a cover check with the Smother modifier. Do not credit the save itself to Smother or claim a cover happened.
- No inferred badge for faceoff outcomes, passes, xG or generic shot types. No numeric tiers or ratings. The test observes the actual ability reads for a controlled game. It also tests spectator, demo, off-team, archive, version, stale-event and visibility guards.
- Reopened archives have no stored ownership provenance. They stay silent, including 0.29.0. Any future engine must be checked independently before allowing its events.

## Helper verification on 9378c12

Run `node --test tests/js/abilityNote.test.cjs`. The controller case verifies hiding the note through rewind and the lead-in to instant replay, then showing it again on the play without changing events or report.

Using the six existing 0.29.0 fixture setups and logs as simulated live contexts, querying the defending side only, 169 of 310 saved shots and 22 of 166 blocked shots qualified. Zero qualified in recorded mode. One setup qualified on every save, so avoid automatic feed messages. These are coverage counts, not estimates of ability strength.

## Native UI verification

Build with `npm run build:game`, then run `electron tests/electron/abilityUI.cjs`. Set `CHAYKA_ABILITY_SCREENSHOTS` to a local output folder to capture the views. The test opens Electron with a temporary profile and a generated seed 5 playoff career. No supplied art pack is needed.

- The before screenshots use `7b23319aa93df7a8426b59f6876043b9d9c151ae`. Aiden Pelletier has 13 distinct legal centre abilities. Lines & Systems shows the count. The full profile renders all 13 names, tiers and effects after saving and reopening. The draft prospect profile has no ability list.
- Player details and the ability list fit at 1024×768, 1280×720, 1440×900 and 1920×1080. At 1024×768 and 125% zoom the name, bio and overall rating fit and the final ability stays reachable by scrolling.
- Space starts replay from a selected play and moves focus to the persistent filter. Space on the disclosure opens the note without starting playback. Both Smother and Shot blocker appear for their qualifying plays. Rewinding before a selected play, selecting an opponent's play and reopening the finished recording all suppress the note.

The native fixture covered NHL views with generated art. AHL and supplied-roster views remain unchecked. Measuring and recalibrating all 16 abilities remains open.
