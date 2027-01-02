// Does the broad goaltending rating still do anything in open play? Both clubs' keepers at 55, then 95.
// Compares everything before a shootout. node scripts/shootout238/goaltending.mjs
import { route, prepare } from "../../candidates/draw204/transport238.mts";
import { digest } from "../../src/renderer/sim/engine/digest.mts";
import { engine } from "../../src/renderer/sim/engine/registry.mts";
import { synthetic } from "../sprintSkills238.mts";
import { setups } from "./lab.mjs";

const play = {
  draw204: (s, seed) => route.result(prepare(s, synthetic(s, { seed, arm: "unknown" })), []),
  stock: (s) => engine().result(s, []),
};
for (const [name, run] of Object.entries(play)) {
  let same = 0,
    games = 0;
  const goals = [0, 0];
  for (const { seed, setup } of setups(9510001, 9510004)) {
    const prints = [];
    for (const [k, value] of [55, 95].entries()) {
      const s = structuredClone(setup);
      for (const t of s.teams)
        for (const p of t.players) if (p.position === "G") p.ratings.goaltending = value;
      const r = await run(s, seed);
      const events = r.events.filter((e) => e.period < 5 && e.type !== "final");
      goals[k] += events.filter((e) => e.type === "goal").length;
      const final = { ...r.final, teams: 0, byPeriod: 0 };
      prints.push(digest({ ...r, finish: "", score: [0, 0], stars: [], events, final }));
    }
    games++;
    same += prints[0] === prints[1];
  }
  console.log(name, { games, identical: same, goalsAt55: goals[0], goalsAt95: goals[1] });
}
