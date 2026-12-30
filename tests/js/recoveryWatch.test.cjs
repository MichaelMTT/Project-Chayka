const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
async function setup() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["affiliate", "core", "create", "lines", "medical", "recoveryWatch", "season", "storage"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );
  const l = x.createLeague({ ...x.defaultConfig(), seed: 1, clubs: 8, playoffClubs: 4, games: 28 });
  return { x, l };
}
const reopen = (x, l) => x.checkLeague(JSON.parse(JSON.stringify(l)));
function injure(x, l, p, description = "Bruised ribs", days = 20) {
  p.injury = { description, days, until: x.addDays(l.date, days) };
}

test("follows a report without changing the injury or game eligibility, and marks a new report reviewed", async () => {
  const { x, l } = await setup();
  const club = x.clubOf(l, l.user);
  club.lines = x.sheetFor(l, club).lines;
  const id = club.lines.forwards[0][1];
  injure(x, l, l.players[id]);
  assert.equal(x.medical(l, l.players[id]).cleared, true);
  assert.equal(x.available(l, l.players[id]), false);
  assert.equal(x.recoveryStatus(l, l.players[id]), null);
  const before = JSON.stringify(l);
  const n = x.setRecoveryWatch(l, id, "club", true);
  assert.equal(JSON.stringify(l), before);
  assert.equal(x.setRecoveryWatch(n, id, "club", true), n);
  assert.deepEqual(x.sheetFor(l, club), x.sheetFor(n, club));
  assert.deepEqual(n.players[id].injury, l.players[id].injury);
  assert.equal(n.rng, l.rng);
  const saved = reopen(x, n);
  assert.equal(x.recoveryStatus(saved, saved.players[id]), "following");

  saved.date = x.medical(saved, saved.players[id]).next;
  assert.equal(x.recoveryStatus(saved, saved.players[id]), "updated");
  const reviewed = reopen(x, x.setRecoveryWatch(saved, id, "club", true));
  assert.equal(x.recoveryStatus(reviewed, reviewed.players[id]), "following");
  const stopped = reopen(x, x.setRecoveryWatch(reviewed, id, "club", false));
  assert.equal(x.recoveryStatus(stopped, stopped.players[id]), null);
  assert.equal(x.available(stopped, stopped.players[id]), false);
});

test("a concussion stays excluded, calendar recovery has the same results and the update can be dismissed", async () => {
  const { x, l } = await setup();
  const { quickEngine } = await import("../../scripts/quick.mjs");
  const p = x.roster(l, l.user)[0];
  injure(x, l, p, "Concussion", 1);
  const tracked = x.setRecoveryWatch(l, p.id, "club", true);
  assert.equal(x.available(tracked, tracked.players[p.id]), false);

  const results = await Promise.all(
    [l, tracked].map((career) => x.advance(career, quickEngine, "day")),
  );
  const [control, followed] = results.map(({ league }) => league);
  const n = reopen(x, followed);
  assert.equal(n.players[p.id].injury, null);
  assert.equal(x.available(n, n.players[p.id]), true);
  assert.equal(x.recoveryStatus(n, n.players[p.id]), "recovered");
  assert.throws(
    () => x.setRecoveryWatch(n, p.id, "club", true),
    /no longer has an active medical report/,
  );
  const dismissed = x.setRecoveryWatch(n, p.id, "club", false);
  assert.ok(
    JSON.stringify(dismissed) === JSON.stringify(reopen(x, control)),
    "following recovery must leave the saved career identical once dismissed",
  );
  assert.equal(x.setRecoveryWatch(dismissed, p.id, "club", false), dismissed);
});

test("affiliate follow-up stays with the player through assignment and only their controlling club can see it", async () => {
  const { x, l } = await setup();
  const p = x.roster(l, l.user, "minors")[0];
  injure(x, l, p, "Shoulder");
  assert.throws(() => x.setRecoveryWatch(l, p.id, "club", true), /no longer on this bench/);
  const n = reopen(x, x.setRecoveryWatch(l, p.id, "minors", true));
  assert.equal(x.recoveryStatus(n, n.players[p.id]), "following");
  n.players[p.id].status = "club";
  assert.equal(x.recoveryStatus(n, n.players[p.id]), "following");
  const rival = n.clubs.find((c) => c.id !== n.user).id;
  n.players[p.id].clubId = rival;
  assert.equal(x.recoveryStatus(n, n.players[p.id]), null);
  assert.throws(() => x.setRecoveryWatch(n, p.id, "club", false), /no longer on this bench/);
  n.user = rival;
  assert.equal(x.recoveryStatus(n, n.players[p.id]), null);
  const now = x.setRecoveryWatch(n, p.id, "club", true);
  assert.equal(x.recoveryStatus(now, now.players[p.id]), "following");
  now.players[p.id].recoveryWatch.window = ["invalid", now.date];
  assert.throws(() => reopen(x, now), /A medical follow-up is damaged/);
});

test("the Injuries screen offers a follow-up, shows actual coverage and shows a recovered player with other restrictions", async () => {
  const { x, l } = await setup();
  const { createServer } = await import("vite");
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const club = x.clubOf(l, l.user);
  club.lines = x.sheetFor(l, club).lines;
  const id = club.lines.forwards[0][1];
  injure(x, l, l.players[id]);
  const cover = x.sheetFor(l, club).lines.forwards[0][1];
  const server = await createServer({
    root: require("node:path").join(__dirname, "../.."),
    configFile: false,
    logLevel: "error",
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  try {
    const { Injuries } = await server.ssrLoadModule("/src/renderer/sim/ui/Medical.tsx");
    const render = (league) => renderToStaticMarkup(createElement(Injuries, { l: league }));
    const active = render(l);
    assert.match(active, /Follow recovery/);
    assert.match(active, /Out until recovered/);
    assert.match(active, /Current lineup cover/);
    assert.ok(active.includes(l.players[cover].name));
    assert.doesNotMatch(active, /Yes, at the last check/);
    const tracked = x.setRecoveryWatch(l, id, "club", true);
    assert.match(render(tracked), /Stop following/);
    tracked.players[id].injury = null;
    tracked.players[id].suspension = { reason: "Fixture", games: 1 };
    const recovered = render(tracked);
    assert.match(recovered, /Recovery updates/);
    assert.match(recovered, /Recovered, other roster restrictions apply/);
    assert.match(recovered, /Dismiss recovery update/);

    const { viewOf } = await server.ssrLoadModule("/src/renderer/sim/franchise/affiliate.mts");
    const farmPlayer = x.roster(tracked, tracked.user, "minors")[0];
    injure(x, tracked, farmPlayer, "Shoulder");
    const farmTracked = x.setRecoveryWatch(tracked, farmPlayer.id, "minors", true);
    assert.match(render(viewOf(farmTracked)), /Stop following/);
    assert.doesNotMatch(render(viewOf(farmTracked)), /Recovered, other roster restrictions apply/);
  } finally {
    await server.close();
  }
});
