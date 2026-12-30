# Instructions for agents

Read `CLAUDE.md`. It applies to every agent. Skills are in `.claude/skills`, and `.agents/skills` points to them. After changing a skill run `node scripts/sync-skills.mjs`.

Follow docs/TEAM_PLAN.md for ownership. jsim19 leads all remaining M and J sessions and releases. Michael is handling spot bug fixes only.

## Routine code searches (all agents)

- Search tracked source first: `git ls-files` or `rg -n <pattern> src tests scripts packaging docs`; read only relevant line ranges. Keep `rg`'s normal ignore handling enabled. Do not use whole-tree recursive enumeration or bypass ignore rules for routine work.
- Treat `Chayka Assets/` (17,000+ images and roster data), `release/`, `dist/`, `node_modules/`, and `.release-check/` as opaque runtime/build inputs. Exclude them from routine search, file listings, context ingestion, and agent handoffs. Do not enumerate, read, copy, hash, or open individual assets merely to understand code. Keep every asset in place; these are search boundaries, not packaging or runtime exclusions.
- For an assigned asset-specific, updater, import, or packaging issue, consult `docs/ASSETS.md` and the relevant loader or manifest first. Inspect only necessary named files or bounded samples; intentional integrity/packaging checks must still run exactly as designed. Never change existing asset inventory, Git exclusions, build inputs, or verification behavior just to reduce agent context.

## Codex controller mode

Work solo by default. Delegate only when explicitly requested and when independent work saves time. When the user requests a controller or parallel Codex agents, use `docs/CODEX_AGENTS.md`. Assign each child a bounded task, explicit supported model and reasoning effort chosen for that task, and an isolated worktree for any edits. Do not hard-code model/effort in role files. Respect active fixes and the current team plan; the main controller alone integrates, verifies and promotes work. This does not require delegation for every ordinary session.
