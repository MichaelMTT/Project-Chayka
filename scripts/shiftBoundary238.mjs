// Test-only validation of historical sheet boundaries. Do not rewrite stored shifts.
export function classifyReturns(stint, release) {
  const changed = release.groups.some(
    (v, k) =>
      v.length !== stint.groups[k].length ||
      v.some((p) => !stint.groups[k].includes(p)) ||
      stint.goalies[k] !== release.goalies[k],
  );
  if (!changed) return [];
  const ids = [];
  for (let k = 0; k < 2; k++) {
    const before = stint.groups[k],
      at = release.groups[k],
      box = stint.penalties[k].split(",");
    const added = at.filter((p) => !before.includes(p));
    if (
      release.tick !== stint.endTick - 1 ||
      stint.goalies[k] !== release.goalies[k] ||
      stint.returnCounts?.[k] !== release.counts[k] ||
      before.some((p) => !at.includes(p)) ||
      added.some((p) => !box.includes(p)) ||
      new Set(at).size !== at.length ||
      added.length !== release.counts[k] - stint.counts[k]
    )
      throw Error("Unexplained release group change");
    ids.push(...added);
  }
  if (!ids.length) throw Error("Missing returning player");
  return ids;
}
export function auditRestart(g) {
  const excluded = new Set(),
    periods = new Set();
  for (const [i, s] of g.shifts.entries()) {
    if (!s.postHorn) continue;
    const prior = g.shifts[i - 1];
    if (
      !prior ||
      prior.period !== s.period ||
      periods.has(s.period) ||
      prior.endClock !== 0 ||
      prior.endTick >= s.startTick ||
      s.startClock !== 0 ||
      s.endClock !== -1 ||
      !s.restart ||
      s.endTick - s.startTick !== 1 ||
      s.attempts.length ||
      g.rows.some((r) => r.release.tick === s.startTick)
    )
      throw Error("Unexplained post-horn exposure");
    const draws = g.events.filter(
      (e) => e.type === "faceoff" && Math.round(e.t * 10) === s.startTick - 1 && e.clock === 0,
    );
    if (
      draws.length !== 1 ||
      !g.events.some((e) => e.type === "stoppage" && Math.round(e.t * 10) === prior.endTick - 1) ||
      !g.events.some((e) => e.type === "period-end" && Math.round(e.t * 10) === s.startTick)
    )
      throw Error("Missing restart evidence");
    periods.add(s.period);
    excluded.add(draws[0].id);
  }
  return excluded;
}
