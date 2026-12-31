# Local NHL asset metadata

Run the CLI against a dedicated user directory, outside any Git checkout.

~~~powershell
node scripts/nhl-asset-pack.mjs "$env:LOCALAPPDATA/ChaykaAssetLab/NHL"
node scripts/nhl-asset-pack.mjs "$env:LOCALAPPDATA/ChaykaAssetLab/NHL" --offline
~~~

Pass `--local` and an existing artwork directory to compare names, dates of birth and local player IDs. The CLI reads the players CSV and checks only matched image paths. It leaves the artwork directory and all careers untouched. A local portrait counted as present is a file check. Its licence and image quality are separate.

The manifest binds a schema version, creation time and SHA-256 of the JSON payload. The journal consists of complete, timestamped snapshots. A successful refresh publishes one complete snapshot. Offline loading checks the digest and can reopen the preceding valid snapshot if a newer file is invalid. The source cache reuses roster and prospect responses for six hours. Use `--fresh` only when requesting a newer point-in-time snapshot. The NHL's current aliases can resolve to official season and date endpoints.

The pack records the 32 NHL clubs and observations from current rosters and listed prospects. Club IDs start with `nhl:club:` and player IDs with `nhl:player:`. Dates reflect when the provider responded. A roster appearance is evidence of the source listing. Contract terms, free agency, waiver status and prospect rights require separate verification. Prospect listing coverage is incomplete. AHL and other leagues need their own provider, stable namespace and dated source observations.

Image links are references supplied by the provider. Counts describe reference presence, including possible provider placeholders. The CLI never downloads image files. Existing local photos, staff graphics and club artwork remain in the available artwork pack. The game continues to use its current artwork and generated fallback. The CLI has no gameplay or installer integration. Use the existing local artwork format to supply verified local images once use rights have been established.

Sources

- NHL current roster and prospects feeds. [Official NHL API](https://api-web.nhle.com/v1/roster/ANA/current)
- NHL standings, team identity and logo links. [Official NHL standings API](https://api-web.nhle.com/v1/standings/now)

## First live snapshot

Captured 2026-12-31 at 03:25 UTC. The 539,169-byte metadata pack contains 32 clubs, 805 roster identities and 645 prospect identities, with 1,402 distinct player IDs across the feeds. The API returned 805 roster headshot references and 32 club logo references. Of the 805 roster identities, 747 matched the supplied local CSV by exact name and birth date and 743 of those had an existing image file. The remaining 58 did not link under this rule. This audit counts exact matches, so broader identity audits have different coverage. Offline reopen and a second cache-hit refresh returned the same file and digest.
