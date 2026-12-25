---
name: chayka-bug-triage
description: Use when a bug is reported or a GitHub issue is picked up.
---

# Bug triage

1. Reproduce it with a seed: a failing test in `tests/js`, built on a small league.
2. Name the layer: rule, page, import, saved data, engine, or a limit of the NHL 27 save tools. Such a limit must not become a rule of the game.
3. Fix the cause where the question is answered once (table in `docs/ARCHITECTURE.md`). Do not patch the page.
4. The message must name what is wrong and what to do.
5. Try it in the running app.
6. Put the issue number in the commit, and update `KNOWN_ISSUES.md` and `CHANGELOG.md`.

P0: loses progress or blocks play. P1: wrong hockey or a missing main feature. P2: awkward.
