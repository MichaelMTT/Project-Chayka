# Simulation

The match engine moves twelve players and a puck ten times a second, and decides passes, checks, shots and penalties from ratings, tactics, tiredness and position. Shots are decided by a probability model fed by the tracked situation. [ENGINE_API](ENGINE_API.md) lists what it models, its limits and its versions. [SIMULATION_REALISM](SIMULATION_REALISM.md) compares it with real totals.

- **Watched or not, the same game.** One seed and the same coaching commands give the same result. Tests compare digests.
- **Never edit a released engine.** Copy it to `sim/engine/frozen`, add it to `registry.mts`, then raise the version of the live one.
- **Speed.** Roughly 70 ms for a simulated game on one core. Workers run several at once.

| Lab | Use |
| --- | --- |
| `scripts/simlab.mjs` | Season totals from the live engine |
| `scripts/effects.mjs` | What one tactic, line or staff change does |
| `scripts/tunelab.mjs` | The engine beside `docs/validation/nhl27-targets.json` |
| `scripts/careerlab.mjs` | Whole careers on the live engine, rules checked every season |
| `scripts/leaguelab.mjs` | Contracts, trades and ages over many seasons, on a score-only stand-in |
| `scripts/warlab.mjs` | The value model against lineup swaps |

The stand-in in `scripts/quick.mjs` and the preview engine say nothing about how hockey is played. Do not judge scoring by them.
