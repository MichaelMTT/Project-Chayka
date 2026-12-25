---
name: chayka-repository-consolidation
description: Use when bringing code or history from the older Blue Line branches into Project Chayka, or when asking where a file came from.
---

# Repository consolidation

- `MIGRATION.md` lists every source branch, its last commit and where it went. Update it when something else is brought in.
- The original repository and its worktrees are read-only for this project. Fetch from them, never push, reset or delete.
- `git merge` with history. Do not paste files, so authorship stays.
- Branches `archive/*` hold work that was not merged. The tag `baseline/blue-line-3ad6290` is the starting point.
- After a merge run `npm run typecheck`, `npm run test:js` and `npm run smoke`.
- Before pushing, look for binaries, saves, secrets and personal paths in what is new.
