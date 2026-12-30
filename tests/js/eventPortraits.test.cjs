const test = require("node:test");
const assert = require("node:assert/strict");
const { resolve } = require("node:path");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

test("#200 replay portraits use the on-ice cache size and never borrow an unrelated face", async (t) => {
  const { createServer } = await import("vite");
  const vite = await createServer({
    root: resolve(__dirname, "../.."),
    configFile: false,
    envDir: false,
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  t.after(() => vite.close());
  const load = (file) => vite.ssrLoadModule("/src/renderer/sim/" + file);
  const { EventCard } = await load("match/EventCard.tsx");
  const { useFranchise } = await load("ui/store.ts");
  const { useArt } = await load("ui/art.ts");
  const { sizes } = await load("heads/studio.ts");
  const { createLeague, defaultConfig } = await load("franchise/create.mts");
  const { setupFor } = await load("franchise/lines.mts");
  const { plain, artFrom } = await load("franchise/art.mts");
  const league = createLeague({ ...defaultConfig(), seed: 200, clubs: 8, playoffClubs: 4 });
  const setup = setupFor(league, league.schedule[0]);
  useFranchise.getInitialState().league = league;
  const [a, b, c] = setup.teams[0].players;
  const goal = {
    id: 1,
    t: 20,
    period: 1,
    clock: 1180,
    type: "goal",
    side: "home",
    player: a.id,
    assists: [b.id, c.id],
  };
  const card = (event, time = 20, earlier = []) =>
    renderToStaticMarkup(
      createElement(EventCard, {
        events: [...earlier, event],
        setup,
        match: { recorded: true, time, replay: { event, speed: 1 } },
      }),
    );
  const generated = (html) =>
    html.split(
      `<canvas class="fx-face" width="${sizes.small.width}" height="${sizes.small.height}"`,
    ).length - 1;
  assert.equal(card(goal, 19), "");
  assert.equal(generated(card(goal)), 3);
  const third = card({ ...goal, id: 3 }, 20, [goal, { ...goal, id: 2 }]);
  assert.match(third, /data-kind="hat-trick"/);
  assert.equal(generated(third), 3);
  for (const event of [
    { type: "injury", text: "Injured. Leaves the game." },
    { type: "goalie-change", text: "Goalie comes in." },
    { type: "goalie-change", text: "Leaves for an extra attacker." },
    { type: "shootout", outcome: "goal" },
  ])
    assert.equal(generated(card({ ...goal, ...event })), 1);
  const penalty = { ...goal, type: "penalty", other: setup.teams[1].players[0].id };
  assert.equal(generated(card(penalty)), 2);
  assert.equal(
    generated(card({ ...penalty, id: 2, side: "away", player: penalty.other }, 20, [penalty])),
    2,
  );
  assert.equal(
    generated(
      card({
        ...goal,
        type: "shot",
        outcome: "saved",
        xg: 0.4,
        other: setup.teams[1].players[1].id,
      }),
    ),
    2,
  );
  // A real player without a photograph and a stale id from an old game keep tonight's sweater.
  league.players[b.id].real = true;
  league.players[c.id].name = "Another player";
  const fallback = card(goal);
  assert.equal(generated(fallback), 1);
  assert.equal(fallback.split('class="pc-jersey"').length - 1, 3);
  const art = artFrom({});
  for (const p of [a, b, c])
    art.faces.set(plain(p.name) + league.players[p.id].birth, p.id + ".png");
  useArt.getInitialState().art = art;
  const supplied = card(goal);
  assert.equal(generated(supplied), 0);
  assert.equal(supplied.split('loading="eager"').length - 1, 2);
  assert.ok(supplied.includes(a.id + ".png") && supplied.includes(b.id + ".png"));
  assert.ok(!supplied.includes(c.id + ".png"));
});
