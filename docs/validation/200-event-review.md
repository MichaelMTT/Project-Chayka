# Event card accessibility and recorded playback (#200)

Based on 8cdc6731 after #248, #251 and #253. Related work is tracked in #169 and #177. No engine, recording, timing or roster changes.

## Reproduction and result

Use a disposable 0.25.0 Port Sterling at Lakehaven playoff recording ending at 5012.1. Watch through the end, then alternate timeline seconds 4994.9 and 4995.2. Previously both visits to the roughing call mounted a fresh status. The card now remains available to read without marking the reviewed penalty as live. The Electron accessibility tree retained Rourke and Roughing without a status node. Scoring cards no longer request a second announcement from the hidden goal text. A live goal with a missing scorer retains that fallback.

## Coverage

- Rendered component checks cover home and away goals, third and fourth goals, single and paired penalties, saves credited to the opposing goalie, injuries, goalie substitutions, pulls and shootout goals and misses. Check first presentation, recorded play, rewind and selected replay. No hat animation during review. Run node --test tests/js/cards.test.cjs tests/js/eventCardView.test.cjs.
- Hidden Electron, 1440 × 900, disposable Buffalo at Boston, supplied local art. Verified scoring for each team across two runs, a Boston logo at centre ice, scorer and assist portraits and a single populated scoring announcement. Space on the goal marker opened the highlight without a live card status. A separate no-art run used generated faces.
- Hidden Electron, 1024 × 768 at 125%, no external art. On the 0.25.0 fixture, Space on the final marker replayed the overtime goal by Heikkinen with Hartwick and Bancroft, then returned to second 1. Reloaded the career and game. Nine goal markers remained. No card at 2940.3, paired fighting calls at 2940.5, save at 3192.3, no call at 4994.9, roughing at 4995.2, no card at second 1. No repeated status or hats.
- Checked DOM and Chromium accessibility semantics, not spoken output from a screen reader. Rare injury, goalie, shootout and hat-trick variants use deterministic rendered fixtures rather than newly played native games. No 0.21 replay divergence investigation or calendar recap changes.

## Assist and penalty credits after 064b0dc

The live and frozen engines filter out the scorer, take the last two teammate touches and reverse them. Event cards use that recorded order without sorting or filtering out unresolved slots. Empty arrays mean unassisted. Missing data or invalid identities get a neutral fallback. Penalties use the recorded opponent, omitting the drawing credit for fighting, paired penalties, unknown and same-team identities.

Replayed the 0.25.0 fixture at 1024 × 768 and 125% via Space on goal markers 8, 1 and 9 (zero, one and two helpers) and sought to 4995.2 for the Rourke penalty drawn by McAllister. Checked both sides of the change. At 1440 × 900 with supplied art the live Boston goal showed Zacha first and Peterka second. The focused card and rendered component tests, type check, build and changed-file Prettier check passed.
