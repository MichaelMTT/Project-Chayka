---
name: chayka-save-integrity
description: Use whenever the saved career format, IndexedDB, backups, import, export or upgrades change.
---

# Save integrity

1. Raise `SCHEMA` in `src/renderer/sim/franchise/upgrade.mts` and add a step from the version before. Never edit an old step.
2. Check the new fields in `checkLeague` in `storage.mts`.
3. Test that an old career opens, that upgrading twice changes nothing, and that a damaged one is refused. See `tests/js/condition.test.cjs` and `rosterRules.test.cjs`.
4. Every write is one transaction. Copy the old career with `backUp` before replacing it.
5. Backup rules are in `backups.mts`, tested in `tests/js/backups.test.cjs`.
6. `npm run smoke` proves that a career survives a restart.
7. Keep careers small: do not store what can be worked out again.
