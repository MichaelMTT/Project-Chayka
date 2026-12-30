# Voluntary GM employment (#156 and #157)

A qualifying invitation pauses the calendar once and appears in the Inbox and Front Office under Owner goals. Advance to stay, decline immediately or review and confirm the move. Single-club saves omit the optional version 1 file. The preview planner can represent unemployment, but a persisted career must always have a valid current club. No scenario, guest, legacy slot, coaching identity or AHL view can initiate an appointment.

## One testable hiring policy

On the day before camp, issueInvitation may invite a finalist to the rebuilding club that finished last and missed the playoffs. An owner invitation expires the same day. The manager may decline or explicitly review and accept that exact offer. Neither a destination picker nor a financial or trust trigger can initiate a switch. The rule is a prototype for an eventual hiring policy. It does not establish that every struggling club has a vacancy.

Acceptance rechecks the current appointment, saved slot, profile, owner, results, date and outstanding decisions. Pending waivers, offers, bids, active plans, promises, temporary call-ups or other unresolved commitments can block the move. A private clone runs the ordinary transition into camp, including the usual day of simulation. The previous club gets its final statistics and development record before control changes. The new club gets its own class report, owner books and roster decisions. The source is unchanged on failure. Decline does not advance time.

The club file retains its office, prior contract offers and historical scouting estimates. Unmanaged seasons have no invented cash ledger or trust updates. Club-specific trade reports and agent notes keep their source. No watchlist, ongoing staff permission or pending lineup command follows the manager. Service records use the appointment at camp, with June draft choices credited to the outgoing job.

## Acceptance and limits

Run node tests/validation/voluntaryJob.cjs for an opt-in generated calendar with the quick engine. The seed verifies real standings and an unmodified playoff outcome on this balance. If future balance changes affect the result, inspect the qualifier before updating the fixture. The targeted jobTransfer, tenureCredit, employment and offerReview tests cover synthetic returns, invalid offers, stale authority, club reports and save compatibility.

The renderer freezes before the first asynchronous step, drains the current save queue and checks the exact saved source. IndexedDB writes the prior backup, new appointment, career summary and save guard in one transaction. Failure keeps the old job. Success clears private views and reloads the main menu. Continue starts in the new appointment. Former callbacks never receive the new club. A board reset cannot lift the save guard. Import and explicit restoration can replace the timeline.

My Career filters seasons by the club managed at the time. A return does not credit results from the intervening absence.

Native checks use disposable profiles with generated clubs. From the project root run these commands with local Electron and Vite on PATH.

    node tests/validation/buildJobGuard.mjs
    electron tests/electron/jobGuard.cjs
    vite build
    electron tests/electron/jobOffer.cjs

The guard fixture exercises stale confirmations, simultaneous saves, storage conflicts, an aborted summary write, both transfers, board reset and restoration. The app fixture exercises the actual controls, reload and club filters with two synthetic summers.

Only the voluntary owner invitation above is supported. Dismissal and unemployment remain disabled until the game can provide a playable fallback and reliable vacancy rules. Returning clubs preserve recorded history without simulating missing private office activity during the absence.
