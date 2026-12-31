module.exports = async () => {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["create", "market", "core", "transactions", "storage"].map(
        (n) => import("../../src/renderer/sim/franchise/" + n + ".mts"),
      ),
    )),
  );
  let l = x.createLeague({ ...x.defaultConfig(), seed: 26, clubs: 8, games: 28, playoffClubs: 4 });
  l.date = x.addDays(l.date, -1);
  const other = l.clubs.find((c) => c.id !== l.user).id;
  const [p, q] = [l.user, other].map((id) =>
    x.roster(l, id).find((p) => p.position === "C" && !p.injury),
  );
  p.name = q.name = "Sam Jones";
  const deal = {
    clubs: [l.user, other],
    players: [[p.id], [q.id]],
    picks: [[], []],
    id: "namesakes",
    date: l.date,
  };
  x.swap(l, deal);
  const r = l.players[q.id];
  r.firstDeal = { age: 22, season: l.season - 5 };
  delete r.contract.clause;
  l = x.sendDown(l, r.id);
  l.date = x.addDays(l.date, 1);
  x.settleWaivers(l, []);
  l = x.callUp(l, r.id);
  x.sign(l, l.players[r.id], l.user, { salary: 1000000, years: 2 }, true);
  const fa = Object.values(l.players).find((a) => a.status === "free");
  x.sign(l, fa, other, { salary: 950000, years: 1 });
  return { x, l, p, q, fa };
};
