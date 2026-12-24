import { newCareer } from "../src/renderer/career/standalone.mts";
import { defaultTactics } from "../src/renderer/sim/engine/contract.mts";
import { liveEngine } from "../src/renderer/sim/engine/liveEngine.mts";
import { pathToFileURL } from "node:url";
export function setup(seed = 1) {
  const c = newCareer("nor", seed);
  return {
    matchId: "lab-" + seed,
    seed,
    rules: { playoff: false },
    teams: c.clubs.slice(0, 2).map((club) => {
      const players = c.players
        .filter((p) => p.clubId === club.id)
        .map((p, i) => ({
          id: p.id,
          name: p.name,
          number: i + 1,
          position: p.position,
          shoots: "L",
          ratings: {
            skating: p.skating,
            shooting: p.offense,
            passing: p.offense,
            puck: p.offense,
            defence: p.defense,
            physical: p.defense,
            faceoffs: p.offense,
            goaltending: p.defense,
          },
        }));
      const ids = players.map((p) => p.id);
      return {
        clubId: club.id,
        name: club.name,
        short: club.short,
        colors: { field: club.color, trim: "#ffffff" },
        players,
        lines: {
          forwards: [0, 3, 6, 9].map((n) => [ids[n + 1], ids[n], ids[n + 2]]),
          defence: [12, 14, 16].map((n) => ids.slice(n, n + 2)),
          powerPlay: [0, 3].map((n, i) => [
            ...ids.slice(n, n + 3),
            ...ids.slice(12 + i * 2, 14 + i * 2),
          ]),
          penaltyKill: [0, 3].map((n, i) => [
            ...ids.slice(n, n + 2),
            ...ids.slice(12 + i * 2, 14 + i * 2),
          ]),
          goalies: ids.slice(18),
        },
        tactics: { ...defaultTactics },
        matching: [],
        instructions: {},
      };
    }),
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const n = Number(process.argv[2] ?? 50);
  if (!Number.isSafeInteger(n) || n < 1) throw Error("Specify a positive game count");
  const totals = { goals: 0, shots: 0, xg: 0, attempts: 0, penalties: 0, ppg: 0 };
  const finishes = { REG: 0, OT: 0, SO: 0 };
  const start = performance.now();
  for (let seed = 1; seed <= n; seed++) {
    const r = await liveEngine.result(setup(seed));
    finishes[r.finish]++;
    if (r.score[0] === r.score[1]) throw Error("Tie " + seed);
    for (const t of r.final.teams) {
      totals.goals += t.score;
      totals.shots += t.shots;
      totals.xg += t.xg;
      totals.attempts += t.attempts;
      totals.penalties += t.pim / 2;
      totals.ppg += t.ppGoals;
    }
    if (r.finish === "SO") totals.goals--;
  }
  console.log({
    games: n,
    finishes,
    meanCombined: Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, v / n])),
    msPerGame: Math.round((performance.now() - start) / n),
  });
}
