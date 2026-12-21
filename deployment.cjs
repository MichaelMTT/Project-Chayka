const norm = (s) =>
  s
    .normalize("NFKD")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");
function deployment(d, request) {
  const team = d.controlledTeam,
    farm = d.overview.affiliate;
  if (request.version !== d.version || team == null)
    throw Error("Reopen this franchise before deploying.");
  const roster = d.players.filter(
    (p) => p.owner === team && (p.team === team || p.team === farm),
  );
  const surname = (p) => norm(p.name.split(" ").slice(1).join(" "));
  const short = (p) => norm(p.name[0]) + surname(p);
  function player(id, club, key) {
    const p = roster.find((r) => r.playerId === id && r.team === club);
    if (
      !p ||
      p.injury ||
      p.position === "G" ||
      p.statusCode !== 0 ||
      !surname(p)
    )
      throw Error("Select a healthy signed skater on the saved roster.");
    if (
      d.players.filter((q) => q.team === club && key(q) === key(p)).length !== 1
    )
      throw Error("Ambiguous name on the game screen.");
    return p;
  }
  if (request.move) {
    const { playerId, team: dest } = request.move;
    if (farm == null || ![team, farm].includes(dest))
      throw Error("Invalid destination.");
    const up = dest === team,
      p = player(playerId, up ? farm : team, short);
    return { up, short: short(p), playerId, dest, owner: team };
  }
  const seen = new Set();
  const lines = Object.entries(request.lines || {}).map(([key, id]) => {
    if (!/^(?:[0-3]-[0-2]|[4-6]-[01])$/.test(key) || seen.has(id))
      throw Error("Invalid or duplicate line assignment.");
    seen.add(id);
    const [r, c] = key.split("-").map(Number);
    const p = player(id, team, surname);
    if (r >= 4 !== ["LD", "RD"].includes(p.position))
      throw Error("Position mismatch.");
    return [r, c, surname(p)];
  });
  if (!lines.length) throw Error("Assign a skater first.");
  return { lines };
}
module.exports = { deployment };
