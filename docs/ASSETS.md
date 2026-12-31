# Assets

| Asset | Source | Licence |
| --- | --- | --- |
| Barlow Condensed | `@fontsource/barlow-condensed` | OFL 1.1, shipped as `barlow-condensed-LICENSE.txt` |
| Archivo | `@fontsource-variable/archivo` | OFL 1.1, shipped as `archivo-LICENSE.txt` |
| Icons | `lucide-react` | ISC |
| Clubs, crests and colours | Made for this project. Crests are drawn in code | Project |
| Player and staff names | Combined from the lists in `franchise/names.mts` | Project |

`packaging/package_native.mjs` stops when it finds a file it does not expect.

## Character studio (#222)

The separate renderer pack in `src/renderer/sim/heads/data` is derived from MakeHuman's core mesh, morph targets and system assets. The project explicitly permits [building another character generator](https://static.makehumancommunity.org/mpfb/faq/build_other_chargen.html) using its [CC0 core assets](https://static.makehumancommunity.org/about/license.html) and [CC0 system assets pack](https://static.makehumancommunity.org/assets/assetpacks/). No attribution is required. Credit to MakeHuman Community. These terms apply to assets, not to the MakeHuman application code. No MakeHuman application code or non-system user contributions are included.

The inherited packer `packaging/heads.py` identifies the specific source folders and conversions. It uses the base body and facial targets, high-poly eyes and brown eye material, eyelashes01, eyebrows 001/004/008/009/012, long01 and ponytail01, male_elegantsuit01, male_casualsuit02 and the young, middle-aged and old male and female system skin maps. The prototype did not retain a source revision or archive checksum. Record and verify both before repacking. Do not substitute third-party downloads without checking each licence. The projected hair brush, comb curves, stubble and beard masks, iris detail, eye highlights and knit patterns are original project code. The reference illustration is not a game asset.

This pack is bundled in the on-demand portrait worker. It adds no files to the supplied folder and never requires a network connection or Python at runtime. Nothing about the CC0 models establishes permission to distribute the existing photographs. See [#168](https://github.com/MichaelMTT/Project-Chayka/issues/168) and [#177](https://github.com/MichaelMTT/Project-Chayka/issues/177).

## Distribution review

The source table above covers generated content and dependencies. The supplied folder is a separate collection. The December 28 local inventory contains 17,266 portraits, 525 logos, 58 flags and 12 CSV files. Source and redistribution evidence remain unverified for each group. File hashes establish identity only.

## Your own pictures

Starting with 1.0.0, packages include generated content and licensed dependencies only. Local pictures and roster databases are never required to build. Do not fetch an earlier portable game as a source of assets.

Use **Set up local rosters** at launch or **Settings → Artwork**. Choose your own Chayka Assets folder or its parent. Keep the folder outside versioned builds. Existing careers retain their players and contracts. Browse local players shows named and dated player rows with their source IDs, including unavailable players. The source list alone establishes neither free agency nor signing rights.

A previously selected folder has priority. **Stop using it** disables automatic discovery. Otherwise the Windows app looks in the profile's Chayka Assets directory, the shared installation directory (%LOCALAPPDATA%\Programs\Project Chayka\Chayka Assets), then next to the running executable. Development builds also look at the project root. A single older managed installation with a readable pack can supply it after a beta.39 upgrade. The game warns when using a versioned location, preserves that directory during cleanup, and asks for a choice when old folders compete. Put a permitted pack in the shared directory once for later updates. The updater does not fetch a third-party collection. Never move your only copy while testing.

A full local lineup for each selected club enables NHL careers and exhibitions. The game matches non-legend NHL rows by team and uses the supplied positions, numbers, names, birth dates and mapped countries. Fully rated teams select the strongest 12 forwards, six defensemen and two goalies, then fill extra roster spots by overall. Other teams use file order by position. Overflow stays with the affiliate. Chayka generates missing ratings, contracts and additional depth. Without complete lineups, the folder can still provide club branding.

Pictures are PNG or JPEG. The tables in the folder's `data` directory say what they are. Each is optional, and other columns are ignored.

| Table | Columns | Used for |
| --- | --- | --- |
| `clubs.csv` | `city,nickname,short,field,trim,division,logo_file` | Clubs that an original career can wear. Four divisions of eight for 32 clubs. `field` lies behind white text, `trim` on black |
| `teams.csv` | `name,logo_file` | Logos of clubs with the same name, such as those of a roster file |
| `players.csv` | `first_name,last_name,birth_date,portrait_file,team,league,position,jersey,country_id,legend` | All leagues. Both names and an exact birthday are required. Conflicting game IDs or photos are rejected. See [the local audit](validation/222-portrait-studio.md) |
| `ratings.csv` | `game_id,birth_date,portrait_id,overall,hand` and Blue-Line attributes | Starting ratings for matching players |
| `coaches.csv` | `first_name,last_name,team`, optional `portrait_file` | Head coach name by club, and a photo |
| `leagues.csv` | `key,logo_file` | League marks under logos/leagues, including NHL and AHL |
| `portraits.csv` | `game_id,first_name,last_name,birth_date,portrait_file,provider,source_id,as_of` | Optional licensed local files under portraits, with the local player ID, provider ID and ISO source date. Only fills a gap for an unambiguous identity. Existing photos take priority. No URL fetching |
| `nations.csv` | `nation,flag_file` | Flags by the three letters the game uses |

Optional `players.csv` evidence can identify an unsigned NHL player through `status=UFA` or
`status=Free Agent` with an empty team, or through a team marker of `UFA` or `Free Agents`.
An NHL or blank league is accepted for those explicit markers. Blank membership by itself has
no market meaning. Signed or rostered matches take precedence. If a source explicitly supplies
opening-season NHL rookie eligibility, set `nhl_rookie_eligible=1` for those players. Without
the flag, NHL rookie eligibility for an imported identity is unknown until established in the career.

The rules are in `src/renderer/sim/franchise/art.mts` and the reading in `src/main/chayka-art.cjs`, which refuses files outside the folder.

### Refreshing the local ratings

Run `node scripts/local-ratings.mjs "<Blue-Line profiles export.json>"` from the project root. The script matches NHL identities by normalized name, date of birth and portrait ID, then writes only the profile fields needed for ratings to the asset folder. Existing careers retain their development history.

Skater skills are grouped in `localRatings.mts` and adjusted together toward the source overall under Chayka's position weights. Faceoffs stay fixed. At 80 faceoffs, even a centre with all other skills at 99 rounds to 97. Goalies use their source overall for Chayka's single goaltending rating. No source ability slots are available in this export. Chayka assigns abilities on creation and applies its normal quality curve in simulation.
