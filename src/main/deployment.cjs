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
  function player(id, club, key, goalie = false) {
    const p = roster.find((r) => r.playerId === id && r.team === club);
    if (
      !p ||
      p.injury ||
      (p.position === "G") !== goalie ||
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
  const ahl = request.ahl === true;
  const club = ahl ? farm : team;
  if (club == null) throw Error("No affiliate in this save.");
  if (request.scratch) {
    const { outgoing, incoming, slot } = request.scratch;
    if (outgoing === incoming || !/^(?:[0-3]-[0-2]|[4-6]-[01])$/.test(slot))
      throw Error("Choose a dressed skater and a different replacement.");
    const [r, c] = slot.split("-").map(Number);
    const out = player(outgoing, club, surname),
      sub = player(incoming, club, short);
    player(incoming, club, surname);
    return { ahl, scratch: [r, c, surname(out), short(sub), surname(sub)] };
  }
  const seen = new Set();
  const lines = Object.entries(request.lines || {}).map(([key, id]) => {
    const [r, c] = key.split("-").map(Number);
    const group = (r < 8 ? 0 : r < 10 ? 1 : 2) + ":" + id;
    if (
      !/^(?:[0-3]-[0-2]|[4-7]-[01]|[89]-[0-4]|1[01]-[0-3])$/.test(key) ||
      seen.has(group)
    )
      throw Error("Invalid or duplicate line assignment.");
    seen.add(group);
    const p = player(id, club, surname, r === 7);
    if (r < 7 && r >= 4 !== ["LD", "RD"].includes(p.position))
      throw Error("Position mismatch.");
    return [r, c, surname(p)];
  });
  if (!lines.length) throw Error("Assign a skater first.");
  return ahl ? { lines, ahl } : { lines };
}
module.exports = { deployment };
