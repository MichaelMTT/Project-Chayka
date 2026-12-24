const test = require("node:test"),
  a = require("node:assert/strict");
const base = {
  schema: 1,
  id: "a".repeat(32),
  version: "a".repeat(64) + "." + "b".repeat(64),
  clubs: [0, 1],
  events: [{ action: "draft", side: 0, assets: [[1], [2]] }],
};
test("separate profiles exchange proposals, counters clear approval and require both sides", async () => {
  const { readProposal, advance, status, receive } =
    await import("../../src/renderer/models/commission.mts");
  let home = advance(base, "offer", 0),
    away = receive([], readProposal(JSON.stringify(home)))[0];
  away = advance(away, "approve", 1);
  a.deepEqual(status(away).approvals, [1]);
  home = receive([home], advance(away, "counter", 1, [[1], [3]]))[0];
  a.deepEqual(status(home).approvals, []);
  a.equal(status(home).revision, 2);
  a.throws(() => advance(home, "decide", 0));
  home = advance(home, "approve", 0);
  a.throws(() => advance(home, "approve", 0));
  home = advance(home, "approve", 1);
  a.equal(status(home).phase, "accepted");
  a.equal(status(advance(home, "decide", 0)).phase, "recorded");
  a.throws(() => receive([home], home));
});
test("reject duplicate assets, diverging histories, malformed files and stale ownership", async () => {
  const { advance, receive, readProposal, problems } =
    await import("../../src/renderer/models/commission.mts");
  const p = advance(base, "offer", 0);
  a.throws(() => advance(p, "counter", 1, [[1], [1]]));
  a.throws(() => receive([advance(p, "approve", 0)], advance(p, "reject", 1)));
  for (const value of [
    "{}",
    JSON.stringify({ ...p, schema: 2 }),
    JSON.stringify({ ...p, extra: "test" }),
    " ".repeat(65537),
  ])
    a.throws(() => readProposal(value));
  a.ok(problems(p, "new", new Map([[1, 1]]), []).length >= 2);
  a.ok(
    problems(
      p,
      p.version,
      new Map([
        [1, 0],
        [2, 1],
      ]),
      [{ ...p, id: "b".repeat(32) }],
    ).length,
  );
});
test("two local profiles exchange only validated data and preserve terminal decisions", (t) => {
  const fs = require("node:fs"),
    path = require("node:path");
  const root = fs.mkdtempSync(
    path.join(require("node:os").tmpdir(), "gm-room-"),
  );
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return import("../../src/renderer/models/commission.mts").then(
    ({ advance, readProposal, receive, status }) => {
      function profile(name) {
        const dir = path.join(root, name);
        fs.mkdirSync(dir);
        const file = path.join(dir, "room.json");
        fs.writeFileSync(file, "[]");
        return (raw) => {
          const list = receive(
            JSON.parse(fs.readFileSync(file, "utf8")),
            readProposal(raw),
          );
          fs.writeFileSync(file, JSON.stringify(list));
          return JSON.stringify(list[0]);
        };
      }
      const a1 = profile("home"),
        a2 = profile("away");
      const offer = a1(JSON.stringify(advance(base, "offer", 0)));
      const approved = a2(
        JSON.stringify(advance(JSON.parse(a2(offer)), "approve", 1)),
      );
      const both = advance(JSON.parse(a1(approved)), "approve", 0);
      const result = readProposal(a2(JSON.stringify(both)));
      a.equal(status(result).phase, "accepted");
      const stale = advance(result, "invalidate", 1);
      a.throws(() => advance(stale, "decide", 0));
      a.throws(() => a1(offer));
      for (const action of ["reject", "withdraw"]) {
        const closed = advance(
          JSON.parse(offer),
          action,
          action === "reject" ? 1 : 0,
        );
        a.throws(() => advance(closed, "approve", 1));
      }
    },
  );
});

test("player reservations expire with the save revision but decisions stay recorded", async () => {
  const { advance, problems, status } = await import("../../src/renderer/models/commission.mts");
  const offered = advance(base, "offer", 0);
  const accepted = advance(advance(offered, "approve", 1), "approve", 0);
  const recorded = advance(accepted, "decide", 0);
  const next = {
    ...base,
    id: "c".repeat(32),
    version: "d".repeat(64) + "." + "e".repeat(64),
    events: [{ action: "draft", side: 0, assets: [[1], [3]] }],
  };
  const owners = new Map([
    [1, 0],
    [2, 1],
    [3, 1],
  ]);
  for (const prior of [recorded, accepted, offered]) {
    a.deepEqual(problems(next, next.version, owners, [prior]), []);
    a.deepEqual(
      problems({ ...next, version: base.version }, base.version, owners, [
        prior,
      ]),
      ["Overlaps proposal aaaaaaaa"],
    );
    a.deepEqual(problems(prior, next.version, owners, []), [
      "Stale save revision",
    ]);
  }
  a.equal(status(recorded).phase, "recorded");
  owners.set(1, 1);
  a.deepEqual(problems(next, next.version, owners, [recorded]), [
    "Ownership unresolved for #1",
  ]);
});
