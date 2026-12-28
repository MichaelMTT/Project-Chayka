---
name: chayka-release-management
description: Use when building, checking or versioning a Windows package.
---

# Release management

Betas and final versions are built and published by GitHub, not on a person's computer. Rules and reasons: `docs/TEAM_PLAN.md`, "Publishing, and being ahead or behind".

1. Each session adds one file to `changes/`. Do not edit the version in `package.json`. The job sets it.
2. After local checks run `node scripts/release-check.mjs --quick` on your branch and fix every FAIL. Tell the other person about a warning.
3. Whoever is promoting the change merges it when the checks of the pull request are green. No review by Michael is needed.
4. Batch related PRs around a tester scenario. Only on an authorized release, check Actions usage and run `gh workflow run release.yml -f level=beta`. Follow it with `gh run list --workflow=release.yml`. It checks, builds, plays the packaged game and the unpacked installer, and publishes. `-f publish=false` only builds.
5. Final versions (`level=final` or `minor`) can be published by whoever is promoting. Tell the other person first. Before one, sum up `changes/` in `CHANGELOG.md`, and update `DEVELOPMENT_STATUS.md`.

**Building here.** `npm run package` writes to `release/` and verifies the complete Chayka Assets folder. On a fresh checkout, `npm run assets` restores it from the pinned beta.1 archive. To try the installer, copy it to an empty folder outside the repository and run it with `--verify`. Inside the repository it can fail with "Access is denied", because editors watch the folder.

Builds are unsigned. Say so.
