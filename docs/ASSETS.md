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

Before wider distribution, record the owner, source URL or agreement, acquisition date, redistribution scope and required attribution for each collection. Track exceptions by relative path. Replace or omit material without clearance and verify a clean offline start. Windows builds are unsigned. Check the installer and portable app signatures before describing any build as signed.

Keep the folder out of Git. After review, stage a dedicated versioned ZIP containing only the Chayka Assets directory. Pin its tag, name, archive digest and extracted inventory together. Test a clean restore and both Windows packages before retiring the current source.

## Your own pictures

Every Windows installer and portable ZIP includes the same 17,861 files (12 CSV tables and 17,849 images). The game works offline after installation.

For a fresh development checkout on Windows, run `npm ci`, sign in with `gh auth login` if needed, then run `npm run assets`. Packaging runs the same check automatically. Without a local folder, the script uses `release/Project-Chayka-0.5.4-beta.1-portable.zip` if present, otherwise it downloads that file from the pinned beta.1 release. Keep that release available. The script verifies the archive and extracts only Chayka Assets.

The build checks paths and file contents against the shared set before and after copying. An altered folder stops the build. Move your modified folder aside before restoring the original. Choose a separate working folder in Settings for experiments. To adopt a new set, publish a versioned source archive, update the archive and inventory hashes in `packaging/assets.mjs` and test a clean restore before merging.

The desktop game looks for `Chayka Assets` beside the executable or in the project root during development. Choosing a different folder or stopping the integration overrides that default across launches. Images stay in the folder. New careers and exports keep the selected names, colours and player data. Existing careers retain their rosters.

A full local lineup for each selected club enables NHL careers and exhibitions. The game matches non-legend NHL rows by team and uses the supplied positions, numbers, names, birth dates and mapped countries. Fully rated teams select the strongest 12 forwards, six defensemen and two goalies, then fill extra roster spots by overall. Other teams use file order by position. Overflow stays with the affiliate. Chayka generates missing ratings, contracts and additional depth. Without complete lineups, the folder can still provide club branding.

Pictures are PNG or JPEG. Six tables in the folder's `data` directory say what they are. Each is optional, and other columns are ignored.

| Table | Columns | Used for |
| --- | --- | --- |
| `clubs.csv` | `city,nickname,short,field,trim,division,logo_file` | Clubs that an original career can wear. Four divisions of eight for 32 clubs. `field` lies behind white text, `trim` on black |
| `teams.csv` | `name,logo_file` | Logos of clubs with the same name, such as those of a roster file |
| `players.csv` | `first_name,last_name,birth_date,portrait_file,team,league,position,jersey,country_id,legend` | All leagues. Both names and an exact birthday are required. Conflicting game IDs or photos are rejected. See [the local audit](validation/222-portrait-studio.md) |
| `ratings.csv` | `game_id,birth_date,portrait_id,overall,hand` and Blue-Line attributes | Starting ratings for matching players |
| `coaches.csv` | `first_name,last_name,team`, optional `portrait_file` | Head coach name by club, and a photo |
| `nations.csv` | `nation,flag_file` | Flags by the three letters the game uses |

The rules are in `src/renderer/sim/franchise/art.mts` and the reading in `src/main/chayka-art.cjs`, which refuses files outside the folder.

### Refreshing the local ratings

Run `node scripts/local-ratings.mjs "<Blue-Line profiles export.json>"` from the project root. The script matches NHL identities by normalized name, date of birth and portrait ID, then writes only the profile fields needed for ratings to the asset folder. Existing careers retain their development history.

Skater skills are grouped in `localRatings.mts` and adjusted together toward the source overall under Chayka's position weights. Faceoffs stay fixed. At 80 faceoffs, even a centre with all other skills at 99 rounds to 97. Goalies use their source overall for Chayka's single goaltending rating. No source ability slots are available in this export. Chayka assigns abilities on creation and applies its normal quality curve in simulation.
