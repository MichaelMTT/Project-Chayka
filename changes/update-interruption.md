### Update recovery checks (#166)

- Added tests for a dropped connection and a disk filling during an update. Both check that retry succeeds and existing files survive.
- Installed Windows recovery after a forced exit still needs testing.
