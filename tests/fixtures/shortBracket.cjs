async function bracket() {
  const f = "../../src/renderer/sim/franchise/";
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["create", "season", "lines", "events", "recap"].map((n) => import(f + n + ".mts")),
    )),
    await import("../../scripts/quick.mjs"),
  );
  const l = x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    bestOf: 3,
    seed: 5,
  });
  l.date = x.seasonDates(l.season).playoffs;
  l.schedule = [];
  x.openPlayoffs(l);
  l.user = l.series[0].clubs[0];
  return { x, l };
}
module.exports = bracket;
