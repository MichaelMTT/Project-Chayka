import { play } from "./vectorLab238.mjs";
import { startOf } from "./realism-situation-moments-169.mjs";
// Held out from release and passing experiments. No changes to the away team.
const arms = [
  null,
  "skater.stickChecking",
  "skater.puckControl",
  "skater.interception",
  "goalie.positioning",
];
const data = [];
for (let i = 0; i < 12; i++) {
  const s = startOf({
    seed: 38240 + i,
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
  const pair = [];
  for (const key of arms) {
    const players = s.teams[0].players
      .filter((p) => (p.position === "G") === key?.startsWith("goalie."))
      .map((p) => ({
        player: p.id,
        skills: { [key]: { kind: "fictional-prior", low: 53, value: 65, high: 77 } },
      }));
    const g = await play(s, [], key ? { version: 2, players } : undefined);
    if (
      g.exposure.differences ||
      g.exposure.releaseChanges ||
      Object.keys(g.reads).some((k) => k !== key)
    )
      throw Error("Exposure or scope mismatch");
    const [home, away] = g.contests;
    const reads = g.reads[key] ?? 0;
    const target =
      key === "skater.stickChecking"
        ? home.stick
        : key === "skater.puckControl"
          ? away.stick
          : key === "skater.interception"
            ? home.lane
            : null;
    if (target && reads !== target.tested) throw Error("Contest read mismatch");
    pair.push({
      reads,
      homeChecks: home.stick.tested,
      homeWins: home.stick.won,
      against: away.stick.tested,
      lost: away.stick.won,
      lanes: home.lane.tested,
      disrupted: home.lane.won,
      goals: g.rows.filter((r) => r.outcome === "goal").length,
      shots: g.rows.filter((r) => ["saved", "goal"].includes(r.outcome)).length,
      penalties: g.events.filter((e) => e.type === "penalty").length,
      ticks: g.exposure.ticks,
      horn: g.exposure.postHornTicks,
    });
  }
  data.push(pair);
}
for (const k of Object.keys(data[0][0])) {
  const totals = arms.map((_, j) => data.reduce((n, p) => n + p[j][k], 0));
  const widths = totals.map((n, j) => {
    const mean = (n - totals[0]) / 12;
    return +(
      2.201 * Math.sqrt(data.reduce((a, p) => a + (p[j][k] - p[0][k] - mean) ** 2, 0) / 132)
    ).toFixed(2);
  });
  console.log(k, totals, ...(["goals", "shots", "penalties"].includes(k) ? [widths] : []));
}
