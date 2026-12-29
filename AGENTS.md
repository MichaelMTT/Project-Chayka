# Instructions for agents

For ongoing development use docs/QUEUE.md and the batch loop in CONTRIBUTING.md. Commit each verified issue locally, then continue within the authorized scope. Push once per related batch.

Read `CLAUDE.md`. It applies to every agent. Skills are in `.claude/skills`, and `.agents/skills` points to them. After changing a skill run `node scripts/sync-skills.mjs`.

Follow docs/TEAM_PLAN.md for ownership. jsim19 leads all remaining M and J sessions and releases. Michael is handling spot bug fixes only.

## Codex controller mode

Work solo by default. Delegate only when explicitly requested and when independent work saves time. When the user requests a controller or parallel Codex agents, use `docs/CODEX_AGENTS.md`. Assign each child a bounded task, explicit supported model and reasoning effort chosen for that task, and an isolated worktree for any edits. Do not hard-code model/effort in role files. Respect active fixes and the current team plan; the main controller alone integrates, verifies and promotes work. This does not require delegation for every ordinary session.
