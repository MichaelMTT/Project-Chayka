# Assets

| Asset | Source | Licence |
| --- | --- | --- |
| Barlow Condensed | `@fontsource/barlow-condensed` | OFL 1.1, shipped as `barlow-condensed-LICENSE.txt` |
| Manrope | `@fontsource-variable/manrope` | OFL 1.1 |
| Icons | `lucide-react` | ISC |
| Clubs, crests and colours | Made for this project. Crests are drawn in code | Project |
| Player and staff names | Combined from the lists in `franchise/names.mts` | Project |

The game ships no photo, logo, recording or data from the NHL, NHLPA, EA or any league. `packaging/package_native.mjs` stops when it finds a file it does not expect.

## Your own pictures

The desktop game looks for `Chayka Assets` beside the executable or in the project root during development. Choosing a different folder or stopping the integration overrides that default across launches. Images stay in the folder. New careers and exports keep the selected names, colours and player data. Existing careers retain their rosters.

A full local lineup for each selected club enables NHL careers and exhibitions. The game matches non-legend NHL rows by team and uses the supplied positions, numbers, names, birth dates and mapped countries. Fully rated teams select the strongest 12 forwards, six defenders and two goalies, then fill extra roster spots by overall. Other teams use file order by position. Overflow stays with the affiliate. Chayka generates missing ratings, contracts and additional depth. Check the permission box when starting a career. Without complete lineups, the folder can still provide club branding.

Pictures are PNG or JPEG. Six tables in the folder's `data` directory say what they are. Each is optional, and other columns are ignored.

| Table | Columns | Used for |
| --- | --- | --- |
| `clubs.csv` | `city,nickname,short,field,trim,division,logo_file` | Clubs that an original career can wear. Four divisions of eight for 32 clubs. `field` lies behind white text, `trim` on black |
| `teams.csv` | `name,logo_file` | Logos of clubs with the same name, such as those of a roster file |
| `players.csv` | `first_name,last_name,birth_date,portrait_file,team,league,position,jersey,country_id,legend` | Photos. Name and birth date must both match, so an invented player never gets a real person's face |
| `ratings.csv` | `game_id,birth_date,portrait_id,overall,hand` and Blue-Line attributes | Starting ratings for matching players |
| `coaches.csv` | `first_name,last_name,team` | Head coach name by club |
| `nations.csv` | `nation,flag_file` | Flags by the three letters the game uses |

The rules are in `src/renderer/sim/franchise/art.mts` and the reading in `src/main/chayka-art.cjs`, which refuses files outside the folder.

**Rules.** Do not commit saves, game files, extracted tables, photos or logos. Real names and rosters come only from a file the user chooses and says they may use. They stay on that computer.

### Refreshing the local ratings

Run `node scripts/local-ratings.mjs "<Blue-Line profiles export.json>"` from the project root. The script matches NHL identities by normalized name, date of birth and portrait ID, then writes only the profile fields needed for ratings to the ignored asset folder. Existing careers retain their development history.

Skater skills are grouped in `localRatings.mts` and adjusted together toward the source overall under Chayka's position weights. Faceoffs stay fixed. At 80 faceoffs, even a centre with all other skills at 99 rounds to 97. Goalies use their source overall for Chayka's single goaltending rating. No source ability slots are available in this export. Chayka assigns abilities on creation and applies its normal quality curve in simulation.
