# NHL roster refresh

Run the maintainer script from a checkout using Node 22.18 or newer.

```powershell
node scripts/nhl-roster-refresh.mjs --cache "$env:LOCALAPPDATA\ChaykaRosterAudit" --teams DET,NJD
```

The command runs offline. It compares the latest two authorized, normalized roster snapshots in that directory for the same team selection. Without a prior snapshot it reports coverage only. Omit the team selection for a 32-club snapshot. Use `--prospects` to review the separate prospect list. A cache miss or an explicit request to collect new data stops the command. Keep these reports and snapshots outside Git.

Only a separately authorized adapter supplied to the module can refresh a snapshot. It uses a six-hour cache, sequential requests and validation before writing. The desktop game only opens a [locally selected metadata pack](nhl-asset-pack.md). It has no network refresh control.

Review source additions, removals, observed team changes, aliases, conflicting birth dates and duplicates before preparing a roster patch. An NHL roster omission does not establish free agency, injury status, a release or an affiliate assignment. Prospect listings do not establish rights or contracts. Verify contract terms, extension effective seasons, rights and assignment chronology with separate evidence. This tool does not update a game, save or installation.
