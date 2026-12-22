# Michael handoff | v1.2 work in progress

Resume michael/roadmap-editor from origin, based on master 1850ea0. Read release/Michael-Blue-Line.md. Both prompts are tracked despite release/ being ignored. Stage only specific tracked prompts, never the release directory. jsim19 can read release/jsim19-Blue-Line.md on this branch and work independently from master on jsim19/watchlist-portraits. No API changes required for his first tasks.

## Implemented

- 1e8d40a splits ownership and milestones through 2.0.
- 0b22cbb adds Roster studio → Ratings → Spreadsheet. Select 1–50 skaters, select a rating, generate CSV, change Proposed and paste CSV or tabular cells. Review before Export or Overwrite. The snapshot, record, name, attribute and current value must match. Each sheet applies one attribute. No file upload, Excel workbook support or automatic overall recalculation.
- Failed replacement previews invalidate old tickets. Ratings batches reject goalie, empty and unsupported edits. Single profiles retain goalie editing.
- Node 24.4 passed 18 tests. Python passed 119 standard tests. TypeScript and Vite production build passed. Existing FastAPI deprecation warning and bundler warnings remain.

## Reproduce the Windows integration checks

Use the project venv with PYTHONPATH set to release/extra. Set BLUE_TEST_SLOT to an absolute disposable BeAGM manual folder with full metadata. Run .venv/Scripts/python.exe -m pytest test_ratings_roundtrip.py -q in a fresh shell. The fixture copies the folder to pytest temp, adjusts Speed by one on two controlled skaters and checks the backup and restored hashes. Leave Faceoff closed for full verification. BLUE_MOCK_IDLE=1 isolates the process check only in this temporary fixture. BLUE_EXPECT_SIZE_REFUSAL=1 tests the rejection path instead. Never relax production save-size restrictions.

## Next work

1. Smoke-test the actual spreadsheet controls, invalid pasted cells, cancel, overwrite, profile refresh, backup and restore with Faceoff closed. Verify two speeds in game, save again and reopen. Compare overall, growth and trade value before and after an in-game day. No derived writes until independently verified.
2. Reproduce the size limitation on a matrix of checkpoints and record which frame grows. Preserve unknown INDEX data. Finish upgrade, restart and profile retention checks in an isolated Windows account.
3. Continue v1.2 gear and ability mapping on controlled fixtures. Then follow the prompts in order. Coordinate optional API requests through docs/jsim19-* before modifying shared files.

## Observed fixture results

- BeAGM0 exported successfully. Two open Faceoff processes correctly blocked the production write. With only idle detection mocked in the temporary fixture, overwrite, reparse of both speeds, backup hash comparison and byte-identical restore passed in 128 seconds. No game reload or UI test performed.
- BeAGM11 required compressed size growth on this batch. Export refused as designed. The separate rejection test confirmed unchanged source and copy hashes and no successful export audit. This is a real compatibility limitation.
- Standard pytest skips this optional integration test. Both fixture scenarios above ran separately. No live franchise was written.
