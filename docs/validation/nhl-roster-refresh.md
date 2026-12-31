# NHL roster refresh

Run the maintainer script from a checkout using Node 22.18 or newer.

```powershell
node scripts/nhl-roster-refresh.mjs --cache "$env:LOCALAPPDATA\ChaykaRosterAudit" --teams DET,NJD
```

Omit `--teams` for all 32 NHL clubs. The default source is the NHL's current roster endpoint. Pass `--prospects` to review its separate prospect listings, with a separate comparison baseline. The first run of a scope records coverage without calling every player a new addition. Keep the same team selection for successive comparisons. A partial scope cannot distinguish someone leaving the source from a player moving to an unrequested club.

The script uses a six-hour local cache per scope. Pass `--fresh` to request a new snapshot sooner. Requests are sequential with at least 500 ms between calls. Any failed or malformed response aborts the refresh and preserves the previous snapshot. The cache directory must be absolute and outside Git worktrees. It contains dated normalized identity snapshots and per-team source URLs and fetch times. No photos or raw responses are downloaded as assets or stored. The report goes to standard output. Keep any saved reports outside the checkout.

Review source additions, removals, observed team changes, aliases, conflicting birth dates and duplicates before preparing a roster patch. An NHL roster omission does not establish free agency, injury status, a release or an affiliate assignment. Prospect listings do not establish rights or contracts. Verify contract terms, extension effective seasons, rights and assignment chronology with separate evidence. This tool does not update a game, save or installation.
