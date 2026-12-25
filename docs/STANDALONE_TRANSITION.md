# Blue Line standalone franchise transition

## Phase 1: independent career and spectator prototype

**Status:** implemented in the source tree; desktop build and test status must be reported separately from native-game companion verification.

Blue Line has two distinct execution paths:

- Companion mode retains its existing verified save-reader, editor, and manual results workflow.
- Career mode starts an original hockey league and writes only its own career data. The standalone Electron launch path skips the Python service, save discovery, native editing, media scanning, and game launch entirely.

The goal is to migrate Blue Line's own management concepts, logic and UI components to an independent simulation, not copy a third-party game's executable, assets, proprietary logic or screens.

### Run

From the Companion directory, run:

    npm run standalone

Or open Launch Standalone.cmd. An existing companion session can open **Career mode** from its sidebar or landing page. To test the installed application after packaging, run BlueLine.exe --standalone.

### Implemented vertical slice

- Six fictional teams, 120 generated players with stable IDs, three skill ratings, ages and contract salaries/terms.
- Ten rounds of home-and-away play with three fixtures in each round.
- Club selection; roster and contract summary; standings; upcoming fixtures; schedule; simple tactical choices.
- Seeded shot-based match simulation, three 20-minute periods, sudden-death overtime and a shootout decider.
- Spectator view with a schematic overhead rink, moving player markers, puck, scoreboard, period clock, shots and goals.
- Play/pause, 8x/24x/60x/120x simulated time and skip to result. A watched match and an instant simulation use the same authoritative engine results.
- Commit results exactly once and advance the current round. Local persistence stores the versioned independent career, not the native slot. Export and import validated standalone JSON to back up or move a career.

### Important boundaries

The pitch/rink positions are illustrative, sampled from the match events, not a per-player movement or physics model. This is an initial simplified event model, not a calibrated recreation of a specific game simulation. No injuries, special teams, fatigue, assists, line chemistry, detailed tactics, playoffs or multiseason support yet. Contracts and ratings are displayed but not editable. Only one active independent career is stored locally (export backups before replacing it); this prototype does not import native saves or bundle game rosters, logos, portraits, animations, commentary or other proprietary assets.

### Migration inventory

| Component | Current companion authority | Standalone design and next step |
|---|---|---|
| Teams and player IDs | Parsed League / Player snapshot | Independent stable identifiers and original roster schema; create a generic, validated original/user-authorized roster import |
| Attributes | Stored native attributes and derived ratings | Separate offensive, defensive, skating and goalie skills; expand role-specific ratings using original formulas |
| Calendar and results | Native season/calendar parser | Own fixture schedule and authoritative simulation, later full-year calendars and playoff brackets |
| Roster and lines | Companion planning and verified native writes | Native-independent lineup slots, scratches, 5v5 units, special teams and fatigue |
| Contracts and cap | Observed salary/term logic | Independent contract ledger, negotiations, cap, transactions and roster rules |
| Scouting and draft | Local boards plus observed prospect records | Original scouting uncertainty, generated draft classes, picks, rights and draft progression |
| Development | Observed changes and progression | Original aging/development model; practice assignments, roles, ice time and injuries |
| Statistics | Observed player/team stats | Match event log feeds goals now; extend to assists, ice time, shots, saves, advanced stats and season history |
| Trades and league control | Proposal workflow / native transactions | Own legal transaction API, AI GMs and trades; reuse original proposal UI concepts |
| Presentation | Save-backed views, local art | Original visual identity, optional user-created/authorized assets, accelerated 2D spectator and match reports |

### Recommended order

1. **Match engine v2**: Separate per-tick state from event log; actual lines, puck carrier, passes, zone entries, defensive coverage, rebounds, penalties, special teams and goaltending. Generate visual positions from those events, with interpolation at 30–60 fps and configurable highlights.
2. **Career database**: Introduce a standalone persistence repository and migration/backup/restore. Adopt a generic import contract for original or authorized roster data. Keep native-save compatibility adapters on the companion side and never make the standalone engine depend on native offsets or services.
3. **Management engine**: Line deployment, transactions, injuries, cap, contract expiry/negotiation, trade evaluation, AI roster management.
4. **Long-term lifecycle**: Complete regular season, playoffs, offseason, draft, progression and offseason AI. Test full 10+ season careers.
5. **UX and packaging**: Consolidate shared original UI components around separate career and companion data sources; ship a standalone launcher and accessibility/scale tests. Add a configurable original game presentation rather than cloning another game's interface.

## Verification

    npm run test:standalone
    npm run build
    node node_modules/electron/cli.js . --standalone-smoke

The model tests cover schedule fairness, unique IDs, deterministic watched/instant results, fixture ordering, duplicate prevention, career persistence, standings, overtime and shootout accounting and tactics. The optional Electron smoke exercises the actual UI without the native bridge or Python.

