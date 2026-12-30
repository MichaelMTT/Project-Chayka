# Trade desk verification (#202)

The scoped review starts from `4d8492f33c2bef22f614e114f1c14b3709e1534f`, the #202 helper and renderer candidate on main `34593ba2f8581fb23aa390f30309a9cbdb2ce874` (#248). The associated renderer and this report identify the local checkpoint. See the [tester criteria](https://github.com/MichaelMTT/Project-Chayka/issues/202).

## What the desk shows

Each team has a filtered asset list with player identity, position, age, cap hit, term, projected depth and current season stats where recorded. The opposing team's crest opens a keyboard-operated chooser with selected and focused states. Crest fallbacks identify fictional teams. The proposal remains between the asset lists.

Fit compares current NHL regular-season shots or blocks per 60 with players in the same position group. Supported evidence comes from the user's selected systems or observed usage on the receiving team. The comparison requires at least 10 games, 100 minutes and eight valid league peers. Observed usage requires at least three receiving players and a rate at least 20% above the peer rate. Rates within 15% of the peer rate are typical. Moderate confidence requires 25 games, 300 minutes and explicit team-system signals. Depth uses listed positions and accounts for outgoing players. Trade valuation, approval, eligibility and simulation use the existing rules.

The fit detail shows known public evidence, the sample confidence and the available attributes that the full profile already exposes. A goalie or a skater without a supported comparison shows Unknown and an explanation. At compact widths More filters exposes secondary controls, and at the narrowest widths the proposal uses the center column without the extra spotlight.

## Local checks

- TypeScript, scoped Prettier check, and Vite build. Four focused trade-fit tests cover receiving systems, same-position peers, missing observations, listed depth, removed players and injuries, and exact trade decisions and RNG.
- Electron 45.8.2 ran against temporary profiles at 1024×768, 1024×768 at 125% zoom, 1280×720, 1440×900, 1920×1080 and 2560×1080. The imported Boston fixture uses seed 2452456849, Dec 6, 2026, and the supplied crest and player art. Its rates were set in the disposable fixture to demonstrate the Point shots comparison for Rasmus Dahlin at 7.5 versus 4.0 shots per 60. The generated seed 3 fixture uses no external art and includes an opposing defenseman with a long name and a controlled 12.0 shot rate.
- Native screenshots show the art and fallback desk, logo-picker focus, radar evidence for Match, Unknown for a goalie and the complete proposal-control area. The layouts showed no horizontal overflow in the measured trade desk sections.
- Native interaction checks covered arrow and Space selection in the team picker, Escape and dialog focus, Full profile and keyboard Back restoration, player and pick empty states, retained selection across position and overall filters and sort, contract/age/cap/trade-block filters, and player add and duplicate prevention using drag events.
- The fixture's 24-of-23 roster proposal showed the legality reason and disabled completion. An incoming offer fit horizontally at 125% zoom with all three controls reachable. Opening it as a counterproposal preserved both assets. Declining it persisted after a manual save and reopen, and both players remained with their original teams.

Screenshot IDs are `Before1024x100` on the pre-review baseline and `Desk1024x125`, `Desk1440x100`, `ChooserZoom`, `SuppliedMatchZoom`, `UnknownZoom`, `LongNameZoom`, `Rejected`, `OfferActions` and `WideGenerated` on the scoped renderer. The reported frame sizes are physical dimensions. Electron exposed 819×614 CSS pixels at 1024×768 and 125% zoom.

Package and combined CI results belong to the integration gate.
