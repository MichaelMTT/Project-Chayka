# Generated portrait framing

The character renderer now shows the shoulders and upper chest. Eight seeded combinations pair jackets, shirts and ties. Identity and wardrobe follow the person, independent of club colours. The coach editor still honours the selected wardrobe and uses a club tie with the custom suit. A generated canvas bypasses the crop intended for photos. The in-memory portrait key includes the shirt and framing revision.

## Checks

- The portrait and artwork suites passed 13 tests. A generated fixture compares the old and new face parameters except clothing, checks palette diversity and follows the same person through a trade, promotion and staff service. Custom sweater and suit choices, schema 14 migration, RNG and exact photo identities are covered.
- TypeScript, formatting and the renderer build passed on the standalone worktree.
- A separate local preview based on the #149 scouting candidate used the same nine changed code and test files. The Windows Electron test starts a disposable profile with simulated scouting evidence. It checks the previous generated roster at 1024 and 1440, the same player before and after changing the viewport, staff, and a newly created coach. At compact widths the existing staff page hides available-candidate icons. The current staff portraits remain visible.
- The old player canvas could disappear on a resize. Cached portraits now remount after the window settles. The test measures rendered colour variety in the first four row portraits and the selected player's face, then checks the portrait after reopening. No render-cache data goes into saves.
- A second native run verified all 12 supplied row photo paths. RGB comparisons of six face regions with the earlier screenshots found zero changes across 11,616 sampled pixels at 1024 and 18,816 at 1440. The generated and supplied scouting runs also checked 1280, 1920, 2560, 5120 and 125% zoom. No roster files, screenshots, user data or new art are included.
