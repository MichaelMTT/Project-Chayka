# Blue Line

A Windows companion for NHL 27 franchise mode. Blue Line reads your franchise save and gives you one place for rosters, lineups, contracts, statistics, scouting and results. It can also write a limited set of verified edits back to a save. You play and simulate in the game.

## Install

Download `Blue-Line-Setup.exe` from the private [releases](https://github.com/MichaelMTT/blue-line/releases). The installer is unsigned, installs per user and needs nothing else. Blue Line checks for updates through a GitHub account with repository access.

See the [user guide](docs/USER_GUIDE.md) for setup, edits, backups and peer sessions.

> Close the game before you overwrite or restore a save, and try new edits on a disposable franchise first.

## Develop

You need Windows, Node 22.18 or newer and Python 3.12. `scripts/launch/Set up Blue Line.cmd` runs these steps for you.

```powershell
py -3.12 -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
py -m pip install Pillow
npm ci
npm start
```

| Command | What it does |
| --- | --- |
| `npm start` | Build the interface and open the app |
| `npm run build` | Type check and build the interface into `dist/` |
| `npm test` | Run the JavaScript and Python tests |
| `npm run format` | Format the JavaScript, TypeScript and CSS |
| `npm run package` | Build the Windows installer into `release/` |

Packaging also needs the .NET Framework 4 compiler, the English Tesseract model and `release/extra`. The [release workflow](.github/workflows/release.yml) shows the full recipe.

## Layout

| Folder | Contents |
| --- | --- |
| `src/main` | Electron main process: windows, files, updates and access to the Python service |
| `src/renderer` | React interface: `pages`, shared `components`, pure `models`, client `state` and `styles` |
| `python` | Local service that reads, checks and edits saves, plus the artwork readers |
| `automation` | PowerShell and screen-reading helpers for isolated game sessions |
| `vendor` | Third-party save parser, with [notices](vendor/THIRD_PARTY_NOTICES.md) |
| `packaging` | Windows installer |
| `scripts` | Developer checks and launchers |
| `tests` | `js` and `python` tests |
| `docs` | Guides, mapping notes, evidence and roadmap |

The installed app keeps the same folders, so a path that works in development works once packaged.

## Documentation

- [User guide](docs/USER_GUIDE.md), [changelog](CHANGELOG.md) and [contributing](CONTRIBUTING.md)
- [Known issues](docs/KNOWN_ISSUES.md), [roadmap](docs/ROADMAP.md) and [testing evidence](docs/TESTING.md)
- [Save format](docs/SAVE_FORMAT.md) and [data mapping](docs/DATA_MAPPING.md)
