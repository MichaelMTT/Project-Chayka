# GM trade history boundary (#156, #157)

The synthetic A → B → A fixture checks club-specific reports, refusal of another club’s note edits and JSON reload. The protected-pick fixture verifies that a previously returned snapshot keeps its pick IDs and a fresh snapshot after reload reflects the replacement pick. The archive does not retain the original ID after rollover. Display these as recorded picks, never as guaranteed trade-day terms.

Before enabling job changes, use `clubTradeReports(l)` in `PastTrades.tsx` instead of reading `l.pastTrades` directly. Use `careerTradeHistory(l)` only for public history. It omits scouting and private notes. A club ID cannot distinguish separate tenures. Bind commands to the active tenure before supporting returns to a former club.

Run `node --test tests/js/pastTrades.test.cjs tests/js/rivals.test.cjs` and `npm.cmd run typecheck`.
