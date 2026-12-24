const test = require("node:test"),
  a = require("node:assert/strict");
test("result labels follow the controlled team at home and away", async () => {
  const { outcome } = await import("../../src/renderer/models/feedback.mts");
  const g = { teams: [1, 2], result: { home: 2, away: 3, finish: "SO" } };
  a.equal(outcome(g, 1), "loss");
  a.equal(outcome(g, 2), "win");
  a.equal(outcome({ ...g, result: null }, 1), "pending");
  a.equal(outcome(g, 3), "pending");
  a.equal(outcome({ ...g, result: { home: 1, away: 1 } }, 1), "tie");
});
test("unsigned rights and affiliate-only records stay distinct from signed payroll", async () => {
  const { contractGroup } = await import("../../src/renderer/models/feedback.mts");
  const p = { owner: 1, team: 2, statusCode: 0, term: 1 };
  a.equal(contractGroup(p, 1, 2), "Signed");
  a.equal(
    contractGroup({ ...p, statusCode: 1, team: 9 }, 1, 2),
    "Unsigned rights",
  );
  a.equal(
    contractGroup({ ...p, owner: -1, statusCode: 255 }, 1, 2),
    "Affiliate only",
  );
  a.equal(contractGroup({ ...p, owner: 4 }, 1, 2), "Affiliate only");
  a.equal(contractGroup({ ...p, owner: 4, team: 7 }, 1, 2), null);
  a.equal(contractGroup({ ...p, owner: -1 }, 1, null), null);
});
test("return date is sourced from the save and unknown diagnosis stays explicit", async () => {
  const { injuryText } = await import("../../src/renderer/models/feedback.mts");
  a.match(
    injuryText({ kind: 7, days: 2, back: "2026-10-01" }),
    /Upper body.*2026-10-01/,
  );
  a.match(
    injuryText({ kind: 123, days: 0, back: null }),
    /Unmapped.*123.*unavailable/,
  );
});
test("hidden scouting ratings do not influence ordering or leak through the prospect data", async () => {
  const { scoutView } = await import("../../src/renderer/models/feedback.mts");
  const p = {
    name: "Z",
    bio: { overall: 94, potential: "Elite", attributes: { Speed: 99 } },
  };
  const rows = [p, { ...p, name: "A", bio: { overall: 45 } }];
  const sameName = scoutView(
    [
      { ...p, offset: 9 },
      { ...p, offset: 2, bio: { overall: 50 } },
    ],
    false,
  );
  a.equal(sameName[0].offset, 2);
  const hidden = scoutView(rows, false);
  a.equal(hidden[0].name, "A");
  a.equal(hidden[1].bio.overall, null);
  a.equal(hidden[1].bio.potential, null);
  a.deepEqual(hidden[1].bio.attributes, {});
  a.equal(scoutView(rows, true)[0].bio.overall, 94);
});
