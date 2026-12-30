const root = "../../src/renderer/sim/franchise/";
async function fixture() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      [
        "jobTransfer",
        "employment",
        "season",
        "storage",
        "core",
        "managers",
        "create",
        "look",
        "careerIdentity",
        "office",
        "offerReview",
        "clubHistory",
        "market",
      ].map((n) => import(root + n + ".mts")),
    )),
  );
  const l = x.newCareer(
    x.managedBy(
      x.createLeague({ ...x.defaultConfig(), clubs: 8, games: 28, playoffClubs: 4, seed: 12 }),
      { id: crypto.randomUUID(), name: "Jamie Kent", age: 40, look: x.presets[0].look },
    ),
  );
  const a = l.user,
    [b, c] = l.clubs.map((c) => c.id).filter((id) => id !== a);
  function summer(l, to) {
    const mine = l.user;
    l.phase = "Free agency";
    l.date = x.addDays(x.seasonDates(l.season).camp, -1);
    l.schedule = [];
    l.affiliate.schedule = [];
    l.series = [];
    l.affiliate.series = [];
    const table = [mine, ...l.clubs.map((c) => c.id).filter((c) => c !== mine && c !== to), to];
    const standings = table.map((clubId, i) => ({
      clubId,
      gp: 28,
      w: 21 - i * 2,
      l: 7 + i * 2,
      otl: 0,
      gf: 70,
      ga: 70,
      pts: 42 - i * 4,
    }));
    l.history.unshift({
      year: l.season,
      standings,
      champion: mine,
      runnerUp: table[1],
      best: { clubId: mine, pts: 42 },
      awards: [],
      series: [
        { round: 1, clubs: [mine, table[2]], wins: [4, 1] },
        { round: 1, clubs: [table[1], table[3]], wins: [4, 2] },
        { round: 2, clubs: [mine, table[1]], wins: [4, 2] },
      ],
    });
    x.clubOf(l, to).plan = "Rebuilding";
    l.offers = [];
    l.office ??= x.officeOf(l);
    l.waivers = [];
  }
  summer(l, b);
  return { l, x, a, b, c, summer };
}
module.exports = fixture;
