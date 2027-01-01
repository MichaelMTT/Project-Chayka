export const vectorVersion = "0.36.0-lab.skills.4";
const keys = [
  "skater.wristAccuracy",
  "skater.wristPower",
  "skater.snapAccuracy",
  "skater.snapPower",
  "skater.slapAccuracy",
  "skater.slapPower",
  "goalie.reboundControl",
  "skater.passing",
  "skater.shotVolume",
  "skater.blocking",
  "skater.stickChecking",
  "skater.interception",
  "skater.puckControl",
  "goalie.positioning",
  "goalie.puckHandling",
] as const;
export type Key = (typeof keys)[number];
type Grade =
  { kind: "unknown" } | { kind: "fictional-prior"; low: number; value: number; high: number };
export type SkillVector = Readonly<{
  version: 2;
  players: ReadonlyArray<{ player: string; skills: Partial<Record<Key, Grade>> }>;
}>;
type Setup = { teams: ReadonlyArray<{ players: ReadonlyArray<{ id: string; position: string }> }> };
function exact(x: unknown, keys: string) {
  if (
    !x ||
    typeof x !== "object" ||
    Object.getPrototypeOf(x) !== Object.prototype ||
    Object.keys(x).sort().join() !== keys
  )
    throw Error("Invalid vector fields");
}
export function compile(setup: Setup, vector?: SkillVector) {
  const rows = new Map<string, Readonly<Partial<Record<Key, Grade>>>>();
  if (vector !== undefined) {
    exact(vector, "players,version");
    if (vector.version !== 2 || !Array.isArray(vector.players))
      throw Error("Invalid vector version");
    const roster = setup.teams.flatMap((t) => t.players);
    for (const entry of vector.players) {
      exact(entry, "player,skills");
      const { player, skills } = entry;
      const selected = roster.filter((p) => p.id === player);
      if (
        typeof player !== "string" ||
        !player ||
        rows.has(player) ||
        selected.length !== 1 ||
        (selected[0].position === "G" && skills && Object.keys(skills).length === 0) ||
        !skills ||
        Object.getPrototypeOf(skills) !== Object.prototype
      )
        throw Error("Invalid player");
      const copy: Partial<Record<Key, Grade>> = {};
      for (const id of Object.keys(skills) as Key[]) {
        if (!keys.includes(id) || (selected[0].position === "G") !== id.startsWith("goalie."))
          throw Error("Unsupported skill");
        const g = skills[id];
        if (g?.kind === "unknown") exact(g, "kind");
        else {
          exact(g, "high,kind,low,value");
          if (
            !g ||
            g.kind !== "fictional-prior" ||
            ![g.low, g.value, g.high].every(Number.isFinite) ||
            !(1 <= g.low && g.low < g.value && g.value < g.high && g.high <= 99)
          )
            throw Error("Unsupported grade");
        }
        copy[id] = Object.freeze({ ...g });
      }
      rows.set(player, Object.freeze(copy));
    }
  }
  return (player: string, key: Key) => {
    const g = rows.get(player)?.[key];
    return g?.kind === "fictional-prior" ? g.value : undefined;
  };
}
