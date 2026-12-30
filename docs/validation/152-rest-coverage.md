# M47 rest coverage and engine boundary (#152)

Reviewed 3808dbe73f253845bfa9ef4227f3b0dfbe553720 with J34, the secondary rib classification and #204 locks. This is an internal read-only API for the medical decision screen. The user cannot play injured skaters in this change.

## Management handoff

Call restPreview(l, id) in restPreview.mts for today's controlled roster. Use restPreview(viewOf(l), id) for the affiliate. It returns null outside the current bench and on recovery. Display report and conversation as the trainer's existing estimates, player preference and advice. Never use report.cleared as approval. Problems prevent showing a replacement when the team cannot dress legally.

Each cover entry identifies the unit, zero-based row and slot, and today's actual covering player from repairLines. For an extra attacker use slot alone. An automatic lineup without a saved slot or a lock has no known previous occupant. Empty cover is valid. A goalie's pair does not commit a starter. No lines, locks, orders, ratings, contracts, permissions, save fields or engine inputs are changed.

## Why limited use remains unavailable

- medical.mts conditionsOf supplies private dates. Concussions, head injuries and tears require complete healing. Before a future decision check every active condition again at the point of use. The primary report alone is insufficient authorization. Preserve professional objections and the user's ability to decline. Default to rest for unsupported, stale or missing decisions.
- core.mts available, lineLocks.mts and lines.mts exclude injured players. Removing injury to pass any of those checks would incorrectly release protections and affect reserve accounting. An exception needs a game-specific decision checked against the current club, roster status, injury episode, schedule, suspension, waiver status and medical review. Keep the underlying injury intact.
- The current IceTime model shares work between units. minutesOf estimates an average regulation game. It cannot enforce an individual limit through penalties, late shifts, overtime, injuries or coaching changes. Never advertise that estimate as a hard limit or silently relax locks to fit a skater.
- injuries.mts setback is a deterministic review two days before recovery. It can happen while resting. It does not model playing-related recurrence. records.mts and affiliate.mts currently replace the injury on game injury, and season.mts clears the condition on recovery. A second injury while playing would risk erasing the previous episode.

## Required next gate

Coordinate with the queue and replay owners before changing eligibility. Agree on injury episode identity and overlapping recovery first. Review documented playoff cases before any tuning. A versioned match contract needs paired rest and explicitly approved limited participation with enforceable workload and temporary effects, real exposure records, reproducible recurrence calibration, simultaneous conditions and clearance revocation. Compare watched and calendar games, NHL and affiliate, injury substitutions, special teams, overtime and replay reloads. Recheck before puck drop, cancel stale decisions, restore only temporary effects and preserve lineup locks. No probabilities or claimed risk reductions are proposed here.

## Evidence

The fixtures compare the preview with sheetFor, verify saved slots and lock restoration, injury exclusions, missing-duration compatibility, affiliate isolation, goalie shortages and a new injury after recovery. Two identical careers with and without the preview reach the same setback through advance with the same RNG state. The test reloads and jumps to the eve of recovery to check next-day cleanup. This comparison does not establish playing-related recurrence.

TypeScript and formatting passed. All 30 tests passed across restPreview, medical, injuries, lineLocks, iceTime and replay. Replay coverage includes the current engine, blue-line-live 0.2.0 and blue-line-preview 1. This does not exercise every historical version.

## Optional follow-up

Injuries shows the actual lineup cover while a player is out. Choose Follow recovery to keep updates on this screen. A new staff check or a revised trainer window can be marked reviewed. The follow-up stays with the player through an assignment within the same organization and is visible only to the club that requested it. It can be stopped whenever the report is active. Once the injury clears, the screen distinguishes availability from remaining roster restrictions and lets the user dismiss the update.

The optional player field saves the reviewing club and the last reviewed report date and trainer window. Older careers need no migration. Following a player changes neither their injury nor their eligibility and never generates a roster move or a notification. Limited use and recurrence remain subject to the engine and replay gates above.
