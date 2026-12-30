const root = "../../src/renderer/sim/franchise/";
async function emergency() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["assistant", "core", "create", "market", "season", "storage"].map(
        (n) => import(root + n + ".mts"),
      ),
    )),
  );
  const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 3 });
  l.date = l.schedule.find((g) => [g.home, g.away].includes(l.user)).date;
  l.phase = "Regular season";
  const goalies = Object.values(l.players).filter((p) => p.clubId === l.user && p.position === "G");
  const healthy = goalies.find((p) => p.status === "club");
  for (const p of goalies)
    if (p !== healthy) p.injury = { description: "Knee", until: x.addDays(l.date, 30) };
  return { x, l };
}
module.exports = emergency;
