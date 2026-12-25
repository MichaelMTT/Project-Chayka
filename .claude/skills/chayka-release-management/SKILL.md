---
name: chayka-release-management
description: Use when building, checking or versioning a Windows package.
---

# Release management

1. Set `version` in `package.json`, update `CHANGELOG.md`, `ROADMAP.md` and `DEVELOPMENT_STATUS.md`.
2. Run the regression-testing skill.
3. `npm run package` writes a portable zip, `Project-Chayka-Setup.exe` and `SHA256SUMS.txt` to `release/`. The script (`packaging/package_native.mjs`) refuses unexpected files and personal paths.
4. Check the packaged app, not the source: run `Project Chayka.exe --smoke --out=<file>` in the built folder. It uses a new, empty data folder.
5. Copy `Project-Chayka-Setup.exe` to an empty folder outside the repository and run it there with `--verify`. It unpacks beside itself and must exit with 0. Then run `--smoke` on the unpacked app, and delete the folder. Inside the repository it can fail with "Access is denied", because editors watch the folder and Windows then refuses the rename.
6. Commit, tag `v<version>`, push. Publishing a GitHub release needs the owner's yes.

Builds are unsigned. Say so.
