# Chayka Codex controller

Use a current local Codex desktop app or CLI in a trusted checkout. Select the strongest available reasoning model for the main session when a complex integration warrants it; the main session is the controller, not a spawned role. This is a native Codex setup, not a separate server or Claude/local-model orchestrator.

`.codex/config.toml` caps concurrent child agents at three. The four roles in `.codex/agents/` intentionally omit model and reasoning settings so **the controller explicitly chooses BOTH model and reasoning effort on every spawn**, using choices supported by the active account/client. A fixed role setting would override that per-spawn choice. If a recommended model is unavailable, select an available equivalent and record it rather than silently failing or consuming credits unexpectedly.

| Task | Suggested model, if available | Effort |
| --- | --- | --- |
| Narrow research, code mapping, straightforward checks | GPT-6 Luna | High (use supported values) |
| Routine bounded implementation | GPT-6.2 Sol | Medium |
| Simulation, contracts, migration, complex implementation | GPT-6.2 Sol or GPT-6.3 Astra | High or extra high when supported |
| Review and integration risk | GPT-6.3 Astra or GPT-6.2 Sol | High |
| Simple documentation / mechanical task | Available economical model | Low or medium, if supported |

## Operating procedure

1. Fetch latest main; read AGENTS.md, CLAUDE.md, DEVELOPMENT_STATUS.md, docs/TEAM_PLAN.md and current open PRs. Select only the next unblocked Michael session unless the user explicitly assigns another track. Respect jsim19's file ownership, prerequisites, and shared-file rules. Do not take a session already in progress.
2. Define one acceptance target and list tasks that are actually independent. Default to one implementation worker with a researcher and/or tester; reserve a reviewer for the integrated diff. If work is tightly coupled, run it sequentially. Never spawn just to fill capacity. Record each role, task/allowed files, model, effort, dependency and worktree.
3. For each editing worker, create a unique Git branch and worktree from the appropriate verified base, outside the existing working tree. Pass its absolute location and permitted paths. Do not let any agent edit the user's active checkout or another worker's worktree. Research and review are read-only by instruction, not a separate security sandbox. Keep distinct test data and temporary outputs. Stop before an ownership conflict.
4. Spawn each agent with its named role, explicit model and reasoning effort, precise bounded task and acceptance checks. Do not let children delegate or launch other sessions. Collect results and inspect diffs; the controller alone integrates, resolves any overlapping edits, executes final checks, and determines whether the result is release-ready.
5. Follow the project session handoff, deterministic-engine and saved-career rules, and use local checks before any hosted run. For CI/billing check available usage and budget; do not launch redundant packaging or publish speculative builds. Keep the optional Actions archive off unless requested. Only the controller can push, merge or intentionally publish under the user's authorization and normal project gates. No agent should delete prior release assets or use a real tester save without permission.

## Improve skills as work repeats

The controller should notice recurring tasks or a corrected workflow that would benefit the next session. Ask a worker to propose a compact skill when it has repeated a task, learned a reliable procedure, or discovered an important mistake. The controller may create or improve the skill as part of the session without waiting for another prompt, after checking existing skills to avoid duplication.

- Keep the full canonical skill in the existing `.claude/skills` directory, with a unique kebab-case folder and `SKILL.md` containing YAML front matter (name and clear trigger-oriented description), prerequisites, steps, verification and known failure cases.
- Record only procedures supported by an observed successful run or a reproducible test. Strip credentials, personal paths, real career data and transient chat context. Keep narrow instructions and scripts scoped to the task, with clear stopping conditions; do not turn guesses into project rules.
- The controller is the only writer of shared skill files in a session. Review the proposed procedure, try a representative task in an isolated checkout, verify any script and a relevant failure case, then run `node scripts/sync-skills.mjs` and `node scripts/sync-skills.mjs --check`. Commit both the source and its generated Codex wrapper together; never edit the wrappers directly.
- At handoff, record the new or updated skill, evidence of its validation, and any untested behavior. If it changes another contributor's area, coordinate ownership before making it canonical. On future sessions, prefer the validated existing skill rather than rediscovering the procedure.

## Start from the current roadmap

In a new Codex session after pulling this configuration, paste:

> Act as the Project Chayka controller. Read docs/CODEX_AGENTS.md and the latest team roadmap, check main and open PRs. Continue my next unblocked Michael-owned session. Delegate independent research, implementation and testing using the named roles; choose and log the model AND reasoning effort per task. Create separate worktrees for writers. Wait for the results, review the integrated diff, run the local checks, and follow the project handoff. Create or improve a validated shared skill when repeated work warrants it. Report work completed, tests, cost/usage considerations and any blockers. Do not duplicate jsim19's work.

Use `/subagents` in the CLI or the agent activity UI in the desktop app to inspect results. Restart or start a fresh trusted session if the custom roles are not discovered. For hosted Codex or ChatGPT, availability of project-configured roles and model selection may differ; use explicit delegation instructions where supported. Parallel agents consume usage; the cap does not guarantee a quota or cost ceiling.

Reference: [Codex subagents documentation](https://learn.chatgpt.com/docs/agent-configuration/subagents).
