---
name: chayka-contracts-and-cap
description: Use for salaries, the cap, contract talks, extensions, clauses, waiver requests, retention, buyouts, arbitration or offer sheets.
---

# Contracts and cap

Read `docs/CONTRACTS.md`.

- `payroll` in `src/renderer/sim/franchise/market.mts` is the only payroll. Never add salaries up anywhere else, also not in a page.
- `project` then `judge` decide a trade. Add a check there, with a `fix` if the user can solve it.
- Talks: `negotiate.mts`. What a player wants and how the agent works: `wants.mts`. Other clubs' bids: `settleBids` in `market.mts`. Measure with `node scripts/talklab.mjs`. Promises in an offer and how they are checked: `promises.mts`. Clauses: `clauses.mts`. An unknown clause list stays unknown.
- An extension goes in `contract.next`.
- Show deals with `dealText`, type salaries with `src/renderer/sim/ui/MoneyInput.tsx`.
- Tests: `tests/js/rosterRules.test.cjs`, `deals.test.cjs`, `restricted.test.cjs`, `salaryCap.test.cjs`.
