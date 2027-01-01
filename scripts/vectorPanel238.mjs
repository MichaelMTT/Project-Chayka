// Predeclared synthetic stress panel. No fitted players. Compare with the same seed and opposition.
import { play } from "./vectorLab238.mjs";
import { startOf } from "./realism-situation-moments-169.mjs";
const skills = ["wristAccuracy", "wristPower", "passing"];
const data = [];
for (let i = 0; i < 12; i++) {
  const s = startOf({
    seed: 23880 + i,
    setup: {
      shift: [
        {},
        {
          lines: [
            [0, 0],
            [5, -3],
            [-4, 3],
          ][i % 3],
        },
      ],
    },
  });
  const ids = s.teams[0].lines.forwards[0],
    pair = [];
  for (const group of [[], ...skills.map((k) => [k]), skills]) {
    const skillsFor = () =>
      Object.fromEntries(
        group.map((k) => [
          "skater." + k,
          { kind: "fictional-prior", low: 53, value: 65, high: 77 },
        ]),
      );
    const g = await play(
      s,
      [],
      group.length
        ? { version: 2, players: ids.map((player) => ({ player, skills: skillsFor() })) }
        : undefined,
    );
    if (g.exposure.differences || g.exposure.releaseChanges) throw Error("Exposure mismatch");
    const wrist = g.rows.filter(
      (r) =>
        ids.includes(r.release.shooter) &&
        r.release.type === "Wrist shot" &&
        r.release.keeper &&
        r.outcome !== "blocked",
    );
    const sum = (k) => ids.reduce((n, p) => n + g.report.final.players[p][k], 0);
    if (g.exposure.postHornTicks)
      console.log("Post-horn ticks", s.seed, group, g.exposure.postHornTicks);
    pair.push({
      attempts: g.rows.length,
      goals: g.rows.filter((r) => r.outcome === "goal").length,
      penalties: g.events.filter((e) => e.type === "penalty").length,
      wrist: wrist.length,
      misses: wrist.filter((r) => r.outcome === "missed").length,
      elapsed: wrist.reduce((n, r) => n + r.resolvedAt - r.release.at, 0),
      passes: sum("passes"),
      completed: sum("passesCompleted"),
      ...Object.fromEntries(skills.map((k) => [k, g.reads["skater." + k] ?? 0])),
    });
  }
  data.push(pair);
}
for (const k of Object.keys(data[0][0])) {
  const totals = data[0].map((_, j) => data.reduce((n, p) => n + p[j][k], 0));
  const widths = totals.map((n, j) => {
    const mean = (n - totals[0]) / 12;
    return +(
      2.201 * Math.sqrt(data.reduce((a, p) => a + (p[j][k] - p[0][k] - mean) ** 2, 0) / 132)
    ).toFixed(3);
  });
  console.log(
    k,
    totals.map((n) => +n.toFixed(2)),
    widths,
  );
}
