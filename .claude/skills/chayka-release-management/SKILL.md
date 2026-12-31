---
name: chayka-release-management
description: Use when building, checking or versioning a Windows package.
---

# Release management

Betas and final versions are built and published by GitHub, not on a person's computer. Rules and reasons: `docs/TEAM_PLAN.md`, "Publishing, and being ahead or behind".

1. Each session adds one file to `changes/`. The job sets routine versions. For an approved major milestone commit the next major version in package.json and package-lock.json before dispatching level=major.
2. After local checks run `node scripts/release-check.mjs --quick` on your branch and fix every FAIL. Tell the other person about a warning.
3. jsim19 coordinates integration after the PR checks pass, including Michael’s spot fixes.
4. Batch related PRs around a tester scenario. Only on an authorized release, check Actions usage and run `gh workflow run release.yml -f level=beta`. Follow it with `gh run list --workflow=release.yml`. It checks, builds, plays the packaged game and the unpacked installer, and publishes. `-f publish=false` only builds.
5. jsim19 coordinates final versions (`level=final` or `major`). Notify Michael beforehand. Before one, sum up `changes/` in `CHANGELOG.md`, and update `DEVELOPMENT_STATUS.md`.

**Building here.** `npm run package` writes to `release/` using generated content and licensed dependencies. Keep optional local art outside the package. To try the installer, copy it to an empty folder outside the repository and run it with `--verify`. Inside the repository it can fail with "Access is denied", because editors watch the folder.

Builds are unsigned. Say so.
