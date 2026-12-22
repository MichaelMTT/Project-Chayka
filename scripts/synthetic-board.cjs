// Run with Node 24. Only generated records are written to stdout.
(async () => {
  const { slots, blank, keyOf, parseDraft } =
    await import("../rosterModel.mts");
  const boards = blank(),
    players = [];
  for (const [i, club] of ["NHL", "AHL"].entries()) {
    for (const s of slots.slice(0, 20)) {
      const p = {
        name: "Fixture " + players.length,
        playerId: players.length + 1,
        position: s.split(" ")[1],
        team: i + 1,
        owner: 1,
        statusCode: 0,
        term: 1,
        injury: null,
        bio: { birth: null },
      };
      players.push(p);
      boards[club][s] = keyOf(p);
    }
  }
  const draft = parseDraft(
    JSON.stringify({
      schema: 1,
      team: 1,
      career: "Synthetic",
      name: "Both clubs",
      revision: "fixture",
      boards,
    }),
  );
  process.stdout.write(JSON.stringify({ draft, players }));
})();
