# Instructions for agents

Read `CLAUDE.md`. It applies to every agent. Skills are in `.claude/skills`, and `.agents/skills` points to them. After changing a skill run `node scripts/sync-skills.mjs`.

## Codex controller mode

Work solo by default. Delegate only when explicitly requested and when independent work saves time. When Michael requests a controller or parallel Codex agents, use `docs/CODEX_AGENTS.md`. Assign each child a bounded task, explicit supported model and reasoning effort chosen for that task, and an isolated worktree for any edits. Do not hard-code model/effort in role files. Respect the current team plan and jsim19's ownership; the main controller alone integrates, verifies and promotes work. This does not require delegation for every ordinary session.
