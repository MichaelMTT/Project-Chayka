# Project Chayka 1.0.2

**A hockey management simulation for Windows.** Build a roster under the cap, set your lines and decide whether to trust the prospects or trade for help. Watch the game from the bench, change your approach at intermission or simulate ahead to the next decision.

[Download 1.0.2](https://github.com/MichaelMTT/Project-Chayka/releases/tag/v1.0.2) · [Release notes](changes/1.0.2.md) · [Roadmap](ROADMAP.md) · [Report an issue](https://github.com/MichaelMTT/Project-Chayka/issues)

This patch adds international contract talks, expanded opening free agency, local NCAA scouting and clearer lineup previews. The game runs offline with original teams, generated players and an optional GM profile. You can also play as a guest.

## Play on Windows

Use a 64-bit x64 Windows 10 or 11 PC. Leave space for the current game, a recovery copy and an incoming update. You do not need Node.js or GitHub to play.

- **Installer** — Run [Project-Chayka-Setup.exe](https://github.com/MichaelMTT/Project-Chayka/releases/download/v1.0.2/Project-Chayka-Setup.exe) to install for your Windows account.
- **Portable** — Extract the [complete ZIP](https://github.com/MichaelMTT/Project-Chayka/releases/download/v1.0.2/Project-Chayka-1.0.2-portable.zip) to a new folder and run `Project Chayka.exe`. Keep the folder together.

The Windows builds are unsigned. Windows may show a warning. Verify your download against the first two entries in [SHA256SUMS.txt](https://github.com/MichaelMTT/Project-Chayka/releases/download/v1.0.2/SHA256SUMS.txt) using PowerShell `Get-FileHash` before running it.

## Your first season

1. Choose **New career**. Select or create a GM to track your record across careers, or continue as a guest.
2. Choose a team and league rules. Open **Home** for the next opponent and check **Inbox** for decisions.
3. Use **Lines & Systems** for even strength, special teams, ice time and player instructions. Switch between the NHL and AHL to manage the affiliate.
4. Negotiate contracts, monitor payroll, review trades and waiver risks, scout prospects and draft your next class.
5. Watch live, jump to the next moment or simulate a period. Review attempts in **Shots & xG** and follow the season through the playoffs, awards and offseason.

## Optional roster snapshots

Under **League → Hockey World**, choose **NCAA D1 rosters** (or **NCAA → D1 rosters** when the league is listed). Open your authorized 2026–27 men's D1-listed.json. If you have an authorized matching College Hockey News crosswalk, select Optional birth dates and open enrichment.json. Both files stay local and must be reopened after leaving the page. This is a local file picker, with no API key or download. The scouting summary and shortlist are for this page only. The three matching unsigned first-round picks can take a rights-holder offer in the opening season. Only an accepted deal moves a player into the career. See the [patch notes](changes/1.0.2.md) for the required data and limitations.

The expanded free-agent pool needs the complete supported December roster including its original source_table column. Older, reduced local exports can still use generated depth. Start a new career to apply new roster information.

## Keep your careers

Before updating, open **Settings → This career → Career files and backups → Export career** for each career you want to keep. Store exports outside the game folder. Careers save automatically under your Windows profile. The same panel offers earlier backups. Use **Import a career** on the main menu to restore an export. Keep the original export when testing a newer version.

**Updating from 1.0.1** — On the main menu choose **Connect GitHub for updates** if needed. Follow the device sign-in instructions, then select **Check for updates → Review v1.0.2**. Approve the download and choose **Restart**. The updater checks file hashes and builds a separate copy using unchanged local files. Stable installations follow stable releases. For manual updates, use the new installer or extract a fresh portable folder. An older executable may need a pre-update export. Never replace your only good save.

**Local art and rosters** — 1.0.2 ships without the earlier third-party picture and roster collection. Existing careers retain their team and player data. Keep files you have permission to use in a separate Chayka Assets folder outside the installation and update folders. Keep the data subfolder and picture paths together. Updates replace the game files and leave that external folder alone. Select **Settings → App settings → Choose folder** and choose Chayka Assets. If you move it, select the new location again. Missing portraits use a generic silhouette. International player lists require the local tables to stay available. See the [local file guide](docs/ASSETS.md#your-own-pictures) for table formats. You can import CSV or JSON rosters or start with generated players.

## Where the project goes next

1.0.x covers fixes. Later 1.x versions add smaller compatible improvements. 2.0 and 3.0 mark larger feature milestones. The [roadmap](ROADMAP.md) distinguishes open work from shipped features.

## Build from source

Use Windows x64 and Node.js 22.18 or newer. CI uses Node.js 24.

```powershell
npm ci
npx install-electron
npm start
```

Use `npm run check` for types and formatting, `npm run test:js` for automated tests, `npm run smoke` for a disposable desktop career and `npm run package` for local Windows builds. See [architecture](docs/ARCHITECTURE.md), [testing](docs/TESTING.md), [current status](DEVELOPMENT_STATUS.md) and [known issues](KNOWN_ISSUES.md).

## Credits and rights

Project Chayka contributors · Original project code under ISC as declared in the package metadata. Built with Electron, React and Zustand. Thanks to Lucide, Fontsource, the Archivo and Barlow Condensed designers and MakeHuman Community for the CC0 character assets. See [asset credits and terms](docs/ASSETS.md). Third-party components retain their own licenses.

An independent project with no affiliation with or endorsement by any league, team or players’ association. The project license does not grant rights to third-party names, logos, photos, rosters or recordings.
