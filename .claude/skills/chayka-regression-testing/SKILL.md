---
name: chayka-regression-testing
description: Use before every commit, and when deciding which tests a change needs.
---

# Regression testing

| Change | Run |
| --- | --- |
| Anything | `npm run typecheck` and `npm run test:js` |
| Pages, storage, start-up | also `npm run smoke` |
| Rules | also `node scripts/careerlab.mjs 6 4` (1 minute) |
| Engine | also the simulation-calibration skill |

- One bug, one test that fails without the fix. Name it with the bug number.
- Run independent checks at the same time. Long runs go in the background.
- Report failures with their output. Results and dates are in `docs/TESTING.md`.
