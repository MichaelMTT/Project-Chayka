# Project Chayka

An independent hockey management game for Windows. Run a club for as many seasons as you like: lines and tactics, contracts and the cap, trades, scouting and the draft, staff, and games you can watch or simulate. It needs no other game, no save file, no account and no network.

The Windows beta includes club logos, flags, portraits and lineups. You can also use original clubs and players or load a roster file.

Contributors can start with the [work queue](docs/TEAM_PLAN.md) and [game and update audit](docs/validation/2026-12-28-handoff.md).

## Play

For the Windows beta, open [Releases](https://github.com/MichaelMTT/Project-Chayka/releases) and choose the installer or portable ZIP for the latest beta. Keep the Chayka Assets folder beside the game. For development on Windows, sign in to GitHub CLI with repository access and run `npm run assets` after `npm ci`. See [asset setup](docs/ASSETS.md#your-own-pictures).

Unpack `Project-Chayka-<version>-portable.zip` and run `Project Chayka.exe`, or run `Project-Chayka-Setup.exe` to install for your Windows account. Builds are unsigned, so Windows may warn you.

Careers save on your computer after every change, with earlier copies made each month. See [saving](docs/ARCHITECTURE.md#saving).

The CSV roster template is in Settings under Roster file. Both CSV and JSON rosters accept optional `height` in inches (60 to 84) and `weight` in pounds (120 to 330). CSV height also accepts `6'1"`, `6'1`, `6-1` and `6′1″`. You can supply either measurement on its own.

### Beta updates

Install beta.5 manually once. Choose **Connect GitHub for updates** on the Franchise screen and enter the displayed code at github.com/login/device in your browser. Authorize Project Chayka Beta Updates with an account that can read this repository. Windows protects the saved session. No GitHub CLI installation is needed to play or update.

Connected copies check for published releases at launch. Choose **Check for updates** to retry. Choose **Review** to compare the local files with the release index. Approve only the new and changed files. Chayka checks their SHA-256 hashes and copies unchanged files locally into a new Windows build. Files absent from the new version stay behind. Allow room for the current build, one recovery build and the incoming build and keep the game open. **Restart** switches the Start menu shortcut to the new build. The previous executable still works, but newer careers may need the newer engine. Back up your career before updating. Portable users who want to stay portable can instead open **Releases** for the ZIP. **Disconnect** clears local credentials. After a successful launch, Chayka retains the current and previous managed builds. It skips modified, portable and legacy folders. You can keep playing offline.

## Develop

You need Windows and Node 22.18 or newer.

```powershell
npm ci
npm start
```

| Command | What it does |
| --- | --- |
| `npm run assets` | Restore or verify the shared assets for development |
| `npm start` | Build and open the game |
| `npm run dev` | Serve the game in a browser with live reload |
| `npm run test:js` | JavaScript tests, about 10 seconds |
| `npm run smoke` | Build, then play a week in the real app and reload the career |
| `npm run package` | Portable zip and installer in `release/`. In a new checkout run `npx install-electron` first |
| `node scripts/careerlab.mjs 6 4` | Check whole careers without a user |

## Documents

| | |
| --- | --- |
| [DEVELOPMENT_STATUS](DEVELOPMENT_STATUS.md) | Where the work stands and what comes next. **Start here** |
| [ROADMAP](ROADMAP.md) | Work queue and earlier milestones |
| [KNOWN_ISSUES](KNOWN_ISSUES.md) | What does not work, or is not verified |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | How the code fits together |
| [GAME_DESIGN](docs/GAME_DESIGN.md) | What the game is and its rules of design |
| [REALISM_PLAN](docs/REALISM_PLAN.md) | What is not like the NHL yet, with causes and numbers |
| [PLAYER_FEEDBACK](docs/PLAYER_FEEDBACK.md) | What players like and dislike in other games |
| [HOCKEY_TERMS](docs/HOCKEY_TERMS.md) | The words we use |
| [LEAGUE_RULES](docs/LEAGUE_RULES.md), [CONTRACTS](docs/CONTRACTS.md), [LEAGUE_BEHAVIOUR](docs/LEAGUE_BEHAVIOUR.md) | Rules, contract talks and how other clubs act |
| [SIMULATION](docs/SIMULATION.md), [SIMULATION_REALISM](docs/SIMULATION_REALISM.md), [ENGINE_API](docs/ENGINE_API.md) | The live engine and how close it is to real hockey |
| [PLAYER_VALUATION](docs/PLAYER_VALUATION.md) | Goals and wins above replacement |
| [TESTING](docs/TESTING.md) | Tests, labs and results |
| [ASSETS](docs/ASSETS.md) | Where every font, name and picture comes from |
| [WORLD_SIMULATION](docs/WORLD_SIMULATION.md) | Plans only. Nothing is built |
| [HISTORICAL_SCENARIOS](docs/HISTORICAL_SCENARIOS.md) | Scenarios, and the plan for other eras |
| [MIGRATION](MIGRATION.md), [DECISIONS](DECISIONS.md), [CHANGELOG](CHANGELOG.md) | Where the code came from, why, and what changed |
