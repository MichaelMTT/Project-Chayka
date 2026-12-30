# Management authority acceptance (#155)

Base c37cfab76c86a68ed739d1bd67527c03c9541281. Generated clubs only.

- With one available goalie and nobody on the affiliate, seed 3 automatically signed p292 for one year at $850,000. The roster assistant now pauses for the GM. The existing saved role preference permits automatic recalls within cap room and waiver-free assignments, subject to player protection and promised roles. It never authorizes spending or waivers. Asking manually is still available when automatic help is off.
- The assistant shows alternatives and reasons. Every emergency contract and waiver exposure needs current, named, one-time approval. Cancel commits nothing. Salary and term are shown before signing. The normal transaction log and contract message record the signing. The assistant summary distinguishes waivers from assignments. No new permission field, automatic trade, or two-way salary change.
- The named scout can use one existing visit each day. The goalie coach's rest instruction yields to manual starts and unavailable players. The assistant coach's skater proposal needs explicit application. Existing consent, revocation and repeat protections remain in their own systems.
- Interactive multi-day advance pauses at final-day decisions even after reload. Inbox remains the decision surface. The GM can deliberately advance one day. Automated test simulations still use the underlying calendar. An eight-club seed 3 GM-only run used weekly interactive advance and JSON validation at every stop, declined an expiring trade, played all 28 games and reached the draft with one completed season.

## Reproduction

Run npm run check and the targeted tests below.

    node --test --test-concurrency=2 tests/js/emergencyApproval.test.cjs tests/js/rosterAssistant.test.cjs tests/js/goalieRest.test.cjs tests/js/scoutDelegation.test.cjs tests/js/minutesAdvice.test.cjs tests/js/offerReview.test.cjs tests/js/advice.test.cjs

After building the franchise renderer, run electron tests/electron/assistantContract.cjs with local Electron. The disposable profile covers cancel, cap refusal, approval and reload, followed by the recovered seed 3 roster, protection, an alternate waiver decision and reload. The original issue covers the authority boundary. The emergency proposal does not delegate general bargaining, guarantee future ice time or give the assistant permission to spend from any other screen.
