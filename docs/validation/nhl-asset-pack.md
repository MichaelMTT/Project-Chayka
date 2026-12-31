# Local NHL asset metadata

Run the CLI against a dedicated user directory, outside any Git checkout.

~~~powershell
node scripts/nhl-asset-pack.mjs "$env:LOCALAPPDATA/ChaykaAssetLab/NHL"
node scripts/nhl-asset-pack.mjs "$env:LOCALAPPDATA/ChaykaAssetLab/NHL" --offline
~~~

In the installed app, open **Settings → App settings → Artwork** and choose the folder containing an authorized metadata snapshot. The selected artwork folder remains the source of local photos, club logos and coach portraits. Use **Reload metadata** after an authorized snapshot is added. **Disconnect metadata** clears only the NHL metadata preference.

The manifest binds a schema version, creation time and SHA-256 of the JSON payload. The app checks snapshots offline and can use the preceding valid file after an incomplete or damaged replacement. Use a locally authorized snapshot. The diagnostic dataset predates review of the [NHL terms](https://www.nhl.com/info/terms-of-service). Further automated collection requires permission. The command inspects offline snapshots and the builder accepts an explicit source adapter for fixtures or authorized feeds.

The pack records the 32 NHL clubs and observations from current rosters and listed prospects. Club IDs start with `nhl:club:` and player IDs with `nhl:player:`. Dates reflect when the provider responded. A roster appearance is evidence of the source listing. Contract terms, free agency, waiver status and prospect rights require separate verification. Prospect listing coverage is incomplete. AHL and other leagues need their own provider, stable namespace and dated source observations.

Image links are references supplied by the provider. Counts describe reference presence, including possible provider placeholders. The CLI never downloads image files. Existing local photos, staff graphics and club artwork remain in the available artwork pack. The game continues to use its current artwork and generated fallback. Artwork metadata does not change the player pool, contracts or team assignments. Use the existing local artwork format to supply verified local images once use rights have been established.

Sources

- NHL current roster and prospects feeds. [Official NHL API](https://api-web.nhle.com/v1/roster/ANA/current)
- NHL standings, team identity and logo links. [Official NHL standings API](https://api-web.nhle.com/v1/standings/now)

## First live snapshot

Captured 2026-12-31 at 03:25 UTC. The 539,169-byte metadata pack contains 32 clubs, 805 roster identities and 645 prospect identities, with 1,402 distinct player IDs across the feeds. The API returned 805 roster headshot references and 32 club logo references. Of the 805 roster identities, 747 matched the supplied local CSV by exact name and birth date and 743 of those had an existing image file. The remaining 58 did not link under this rule. This audit counts exact matches, so broader identity audits have different coverage. Offline reopen and a second cache-hit refresh returned the same file and digest.

## Desktop verification

The offline desktop matcher linked 774 of 805 official current roster identities to the selected local roster using normalized names, exact dates of birth, documented birthday corrections and explicit NHL provider bindings where present. All 770 linked photo files existed. The prior exact-name audit found 743 local portrait files. The broader 18-missing benchmark used mappings this snapshot and the selected CSV do not reproduce. The remaining 35 use the normal generated fallback. New photos were not downloaded. Existing team and coach artwork follows the selected folder's original mappings.

Native Electron testing used synthetic files and a disposable profile. It created a career offline, selected a pack through App settings, decoded a local portrait, reopened the career and disconnected metadata. The focused tests also cover selection persistence, rollback after a damaged snapshot, explicit provider bindings, collisions, and generated-only artwork packaging.
