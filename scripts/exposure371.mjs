// Offline only. Game-clock tenths, excluding stoppages and shootout attempts.
export function sample(match, shifts) {
  const { tick, period, clock, teams } = match;
  const last = shifts.at(-1);
  const carrier = match.holder?.id ?? null;
  const penalties = teams.map((t) => t.box.list.map((p) => p.player).join(","));
  if (
    last &&
    !last.returnCounts &&
    last.endTick === tick &&
    last.period === period &&
    last.endClock === clock + 1 &&
    teams.every(
      (t, i) =>
        last.counts[i] === t.count &&
        last.score[i] === t.score &&
        last.goalies[i] === (t.pulled ? null : t.goalie.id) &&
        last.penalties[i] === penalties[i] &&
        last.groups[i].length === t.ice.length &&
        t.ice.every((p, j) => last.groups[i][j] === p.id && last.slots[i][j] === p.slot),
    )
  ) {
    last.endTick++;
    last.endClock--;
    last.carries += Number(carrier !== null);
    return;
  }
  const groups = teams.map((t) => t.ice.map((p) => p.id)),
    goalies = teams.map((t) => (t.pulled ? null : t.goalie.id));
  const ids = [...groups.flat(), ...goalies.filter(Boolean)];
  if (new Set(ids).size !== ids.length) throw Error("Duplicate participant");
  for (const t of teams) {
    if (
      t.count < 3 ||
      t.count > 5 ||
      t.ice.length !== t.count + Number(t.pulled) ||
      !t.goalie.goalie ||
      t.ice.some((p) => p.goalie || p.i !== t.i || t.box.has(p.id) || t.byId.get(p.id) !== p)
    )
      throw Error(
        "Invalid unit " +
          JSON.stringify({
            tick,
            period,
            clock,
            count: t.count,
            pulled: t.pulled,
            groups,
            penalties,
          }),
      );
  }
  shifts.push({
    period,
    startTick: tick,
    endTick: tick + 1,
    startClock: clock + 1,
    endClock: clock,
    restart: !last || last.endTick !== tick,
    groups,
    goalies,
    penalties,
    slots: teams.map((t) => t.ice.map((p) => p.slot)),
    score: teams.map((t) => t.score),
    counts: teams.map((t) => t.count),
    carries: Number(carrier !== null),
    states: teams.map((t, i) => state(t.count, teams[1 - i].count)),
    attempts: [],
  });
}
const state = (n, m) => (n === m ? "even" : n > m ? "pp" : "pk");
export function reconcile(shifts, rows, report, playoff) {
  let ticks = 0,
    releaseChanges = 0,
    asymmetric = 0,
    empty = 0,
    zero = 0,
    offset = 0,
    period = 0,
    clock = 0;
  let postHornTicks = 0;
  const byPlayer = new Map(),
    states = { even: 0, pp: 0, pk: 0 };
  for (const s of shifts) {
    const n = s.endTick - s.startTick;
    if (period !== s.period) {
      if (clock !== 0 || s.period !== period + 1) throw Error("Period gap");
      period = s.period;
      clock = period > 3 && !playoff ? 3000 : 12000;
    }
    if (s.startClock !== clock || n !== clock - s.endClock || n <= 0) throw Error("Clock gap");
    clock = s.endClock;
    // A last-tick whistle can restart at 0:00 in 0.35. Preserve sheet credit,
    // isolate the single post-horn tick and never count it as legal exposure.
    if (clock < 0) {
      if (clock !== -1 || s.startClock !== 0 || !s.restart || n !== 1)
        throw Error("Invalid negative clock");
      postHornTicks++;
      s.postHorn = true;
      clock = 0;
    } else ticks += n;
    if (s.postHorn) {
      if (rows[offset]?.release.tick < s.endTick) throw Error("Post-horn shot");
    } else if (s.goalies.includes(null)) empty += n;
    else states[s.states[0]] += n;
    for (let i = 0; i < 2; i++) {
      const ids = [...s.groups[i], s.goalies[i]];
      const sheet = i === 1 && s.returnCounts ? state(s.counts[1], s.returnCounts[0]) : s.states[i];
      if (sheet !== s.states[i]) asymmetric++;
      for (const [j, id] of ids.entries()) {
        if (!id) continue;
        const slots = byPlayer.get(id) ?? {
          even: Array(7).fill(0),
          pp: Array(7).fill(0),
          pk: Array(7).fill(0),
        };
        const slot = s.slots[i][j] ?? 6;
        slots[s.states[i]][slot] += n - 1;
        slots[sheet][slot]++;
        byPlayer.set(id, slots);
      }
    }
    while (offset < rows.length && rows[offset].release.tick < s.endTick) {
      const { release: r, id } = rows[offset++];
      if (
        r.tick < s.startTick ||
        r.period !== s.period ||
        r.clock !== s.startClock - 1 - (r.tick - s.startTick)
      )
        throw Error("Unattributed release");
      if (
        r.groups.some(
          (g, i) =>
            g.length !== s.groups[i].length ||
            g.some((p) => !s.groups[i].includes(p)) ||
            r.goalies[i] !== s.goalies[i],
        )
      )
        releaseChanges++;
      s.attempts.push(id);
    }
    if (!s.attempts.length && !s.postHorn) zero++;
  }
  if (offset !== rows.length || Math.round(report.final.clock * 10) !== clock)
    throw Error("Incomplete game");
  let differences = 0;
  for (const [id, p] of Object.entries(report.final.players)) {
    const slots = byPlayer.get(id);
    let total = 0;
    for (const k of Object.keys(states))
      for (const [j, v] of report.slotTime.players[id][k].entries()) {
        const actual = slots?.[k][j] ?? 0;
        total += actual;
        differences += Math.abs(actual - Math.round(v * 10));
      }
    if (total !== Math.round(p.toi * 10))
      throw Error("TOI mismatch " + id + " " + total + " " + p.toi);
    byPlayer.delete(id);
  }
  if (byPlayer.size) throw Error("Unexpected participant");
  return {
    ticks,
    empty,
    ...states,
    zero,
    postHornTicks,
    stints: shifts.length - postHornTicks,
    releaseChanges,
    asymmetric,
    differences,
  };
}
