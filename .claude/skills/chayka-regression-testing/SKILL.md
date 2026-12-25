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
| Save tools | also `npm run build` and `npm run test:python` |

- One bug, one test that fails without the fix. Name it with the bug number.
- Run independent checks at the same time. Long runs go in the background.
- `test_packaging.py` needs the Windows right to make symbolic links. Without it one test fails with WinError 1314.
- Report failures with their output. Results and dates are in `docs/TESTING.md`.
