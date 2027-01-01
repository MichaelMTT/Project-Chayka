// Full games held out from earlier panels. Change one skill at a time for one team.
import { play } from "./vectorLab238.mjs";
import { startOf } from "./realism-situation-moments-169.mjs";
const arms = [
  null,
  "skater.snapAccuracy",
  "skater.snapPower",
  "skater.slapAccuracy",
  "skater.slapPower",
  "goalie.reboundControl",
];
const data = [];
for (let i = 0; i < 12; i++) {
  const s = startOf({
    seed: 38120 + i,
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
    const goal = key?.startsWith("goalie.");
    const players = s.teams[0].players
      .filter((p) => (p.position === "G") === goal)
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
      throw Error("Scope or exposure mismatch");
    const rebounds = g.rebounds?.[0] ?? { eligible: 0, central: 0 };
    if (goal && (g.reads[key] ?? 0) !== rebounds.eligible) throw Error("Wrong goalie sample");
    const group = {};
    for (const type of ["Snap", "Slap"]) {
      const rows = g.rows.filter(
        (r) =>
          r.release.side === 0 &&
          r.release.type === type + " shot" &&
          r.release.keeper &&
          ["saved", "missed"].includes(r.outcome),
      );
      group[type] = rows.length;
      group[type + "Miss"] = rows.filter((r) => r.outcome === "missed").length;
    }
    const stats = {
      ...group,
      ...rebounds,
      clock: g.exposure.ticks,
      horn: g.exposure.postHornTicks,
      reads: g.reads[key] ?? 0,
    };
    for (const k of ["EV", "PP", "EN", "all"]) {
      let ticks = 0,
        goals = 0,
        shots = 0;
      for (const st of g.shifts) {
        if (st.postHorn) continue;
        const state = st.goalies.includes(null) ? "EN" : st.states[0] === "even" ? "EV" : "PP";
        if (k === "all" || state === k) ticks += st.endTick - st.startTick;
      }
      for (const r of g.rows) {
        const x = r.release;
        const state = x.goalies.includes(null) ? "EN" : x.counts[0] === x.counts[1] ? "EV" : "PP";
        if (k === "all" || state === k) {
          goals += Number(r.outcome === "goal");
          shots += Number(r.outcome === "goal" || r.outcome === "saved");
        }
      }
      Object.assign(stats, { [k + "T"]: ticks, [k + "G"]: goals, [k + "S"]: shots });
    }
    pair.push(stats);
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
  console.log(k, totals, ...(k === "allG" || k === "allS" ? [widths] : []));
}
