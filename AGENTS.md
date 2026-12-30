# Instructions for agents

Read `CLAUDE.md`. It applies to every agent. Skills are in `.claude/skills`, and `.agents/skills` points to them. After changing a skill run `node scripts/sync-skills.mjs`.

Follow `docs/TEAM_PLAN.md` for current ownership and priorities. Codex exclusively handles #218 replay realism; Claude owns Michael’s UI and remaining coordinated tester work; jsim19 continues his assigned roadmap. Check the latest team plan and active branches before changing shared engine or UI interfaces.

Follow the shared code map, asset-search boundaries, focused test strategy and concise handoff rules in `CLAUDE.md`; they apply to Codex, Claude and every child agent.

## Codex controller mode

Work solo by default. Delegate only when explicitly requested and when independent work saves time. When the user requests a controller or parallel Codex agents, use `docs/CODEX_AGENTS.md`. Assign each child a bounded task, explicit supported model and reasoning effort chosen for that task, and an isolated worktree for any edits. Do not hard-code model/effort in role files. Respect active fixes and the current team plan; the main controller alone integrates, verifies and promotes work. This does not require delegation for every ordinary session.
