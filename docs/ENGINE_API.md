# Blue Line live engine v1

Local handoff for Claude. Branch local/simulation-engine, sibling BlueLine-Engine. Import createMatch from ../engine/live.mts in the career renderer once integrated. Engine code only depends on the existing career types and seeded generator. Keep the existing v1 career replay path for old saves.

    const game = createMatch(career, fixture)
    const opening = game.snapshot()
    game.command({side:"home", kind:"tactic", value:"Pressure"})
    const frame = game.advance(4) // four quarter-second ticks
    const delta = game.eventsSince(0) // retain delta.length as next cursor
    const result = game.finish() // instant, from current state
    const tape = game.commands()

advance(ticks) returns a detached snapshot. Pause by withholding ticks. Accumulate fractional ticks using real seconds * speed * 4. Interpolate consecutive samples for display. All coordinates are percentages from the top left. Home attacks right in periods 1 and 3. Velocities are percentage points per second. Match time is elapsed playing seconds. Use the authoritative frame and event stream for graphics and statistics. Replay by passing the saved command tape as the third argument to createMatch with identical original input. Never issue live instructions while reviewing an immutable replay.

This module is independent of save writes. Existing career commitResult verifies the older engine. Route new results through verifyLiveResult before storing a versioned record with the command tape, original roster, starting tactics and seed. Do not replace old replay verification.
