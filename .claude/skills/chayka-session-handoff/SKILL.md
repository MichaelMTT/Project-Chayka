---
name: chayka-session-handoff
description: Use at the end of a session, or before a long pause, so the next one can go on without the conversation.
---

# Session handoff

1. Commit verified issues locally one at a time and continue the authorized batch per CONTRIBUTING.md. At handoff the lead pushes the checked batch once. Nothing half done stays uncommitted without a note.
2. Rewrite `DEVELOPMENT_STATUS.md`: what works, what was checked and how, what is unfinished, the next step with file names. Keep it to one page.
3. Move choices worth keeping to `DECISIONS.md`, bugs to `KNOWN_ISSUES.md` and GitHub, one change note to `changes/` for the next batch.
4. If a skill was wrong or missing a step, fix it in `.claude/skills` and run `node scripts/sync-skills.mjs` followed by `node scripts/sync-skills.mjs --check`.
5. State plainly what was not tested.
