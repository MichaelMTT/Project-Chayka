# Private 2026 Hockey Pro preview

The development launcher only reads local files. Its optional API-Sports checkbox appears after enabling unofficial leagues on a new real-world career. Existing saves have no sportsEdition. If a saved edition is missing the local leagues still load with a warning. Keep a separate preview folder per edition.

## Directory layout and offline use

Use a private root outside Git. Stage the original local pack with scripts/stage-unofficial.mjs into its preview subdirectory. Keep the local artwork companion there as usual. In the root, review.json maps **every** local competition name to an object with id (provider league number or null) and links (local club name to manually confirmed provider team number). Use null for any competition without a counterpart. Supply this file locally. Never put a key, source dump, aliases derived from restricted feeds or a media cache in the repository.

With an existing source directory, run `node scripts/hockey-catalog.mjs ROOT`. This replaces catalog.json and preview/sports.json. Keep previous editions separate. The catalog includes all source entries, links and valid game IDs. Inspect rejected counts, standings sourceId versus mapped id and roster gaps before use. Launch preview/Launch Unofficial.cmd. A new career uses only the small directory and reference game counts. Game results follow the game's own schedule. Source standings, rules, affiliations, players and player rights are never applied.

## Optional online collection

Use PowerShell 7.5+ on the Windows account with its existing encrypted credential and an active subscription. The collector supports 2026 only. In an empty private root, set $source to its source subdirectory and run the following commands once. Existing responses are reused. The attempt journal caps requests at 345 including retries. A new collection needs a fresh budget check. The status calls are separate. Review the catalog classifications before reusing the exclusion list.

```powershell
./scripts/hockey-source.ps1 -OutputFolder $source
$catalog = (Get-Content -Raw (Join-Path $source 'leagues.json') | ConvertFrom-Json -DateKind String).response
$regular = ($catalog | Where-Object { $_.type -eq 'League' -and $_.id -notin 205,150,156,268,269,263 }).id
./scripts/hockey-source.ps1 -OutputFolder $source -Directories -Games (@(256,62,14)+$catalog.id) -Standings $regular
```

Directories require an active regular season on December 31, 2026, four to 64 distinct club names and IDs, no national teams, mapped games and standings for every participant and no rejected games. A differing standings ID can link through a single identical name inside the same competition. The original ID remains in the catalog. Existing local fields take priority even when a source directory includes exhibition opponents or a prior edition. The 2026 Alps Hockey League entry has ambiguous type and stays in the catalog.

For an optional private cache only, run `node scripts/hockey-media.mjs ROOT`. It uses six listed URLs at most with no credentials or redirects. It retains unchanged PNGs and a credit, digest and three-day expiry. Expired references are ignored at launch. Existing local art takes priority. The [media guide](https://www.api-football.com/news/post/optimizing-sports-websites-bunnycdn-api-sports-image-storage-guide) describes caching. [Terms](https://api-sports.io/terms) and third-party rights apply separately. No release or redistribution rights are assumed. Keep the cache and screenshots private.

Use [Hockey v1](https://api-sports.io/documentation/hockey/v1) leagues, teams, games and standings only. The importer has no documented player roster or portrait feed. Event names cannot establish roster membership.

## Validation

Run npm run check, npm run smoke and npm run test:js. Use Electron with tests/electron/unofficialLauncher.cjs and preview/pack.json for the isolated launcher check. Use tests/electron/unofficialLeagues.cjs followed by the assets path and preview folder to check the native new-career flow, standings and roster counts before and after reload. Screenshots go to preview/screenshots.
