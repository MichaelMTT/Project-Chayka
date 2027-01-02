export const keys = [
  "skater.wristAccuracy",
  "skater.wristPower",
  "skater.snapAccuracy",
  "skater.snapPower",
  "skater.slapAccuracy",
  "skater.slapPower",
  "skater.shotVolume",
  "skater.primaryDistribution",
  "skater.passing",
  "skater.puckControl",
  "skater.faceoffs",
  "skater.offensiveAwareness",
  "skater.gapControl",
  "skater.stickChecking",
  "skater.interception",
  "skater.blocking",
  "skater.netFront",
  "skater.defensiveAwareness",
  "skater.speed",
  "skater.acceleration",
  "skater.agility",
  "skater.endurance",
  "skater.strength",
  "skater.balance",
  "goalie.outlet",
  "goalie.puckHandling",
  "goalie.stopping",
  "goalie.glove",
  "goalie.blocker",
  "goalie.lowCoverage",
  "goalie.reboundControl",
  "goalie.positioning",
  "goalie.tracking",
  "goalie.lateralSpeed",
  "goalie.recovery",
  "goalie.endurance",
  "skater.composure",
  "skater.learning",
  "skater.leadership",
  "goalie.composure",
  "goalie.learning",
  "goalie.leadership",
] as const;
export type Key = (typeof keys)[number];
type Grade =
  | { kind: "unknown" }
  | {
      kind: "fictional-prior" | "legacy-prior" | "volume-model";
      low: number;
      value: number;
      high: number;
    };
export type SkillVector = Readonly<{
  version: 3;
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
    if (vector.version !== 3 || !Array.isArray(vector.players))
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
            !["fictional-prior", "legacy-prior", "volume-model"].includes(g.kind) ||
            (g.kind === "volume-model" &&
              (id !== "skater.shotVolume" || g.value < 42 || g.value > 58)) ||
            ![g.low, g.value, g.high].every(Number.isFinite) ||
            !(
              1 <= g.low &&
              g.low < g.high &&
              g.high <= 99 &&
              (g.kind === "legacy-prior"
                ? g.low <= g.value && g.value <= g.high
                : g.low < g.value && g.value < g.high)
            )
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
    return g?.kind === "fictional-prior" || g?.kind === "volume-model" ? g.value : undefined;
  };
}

// Only for explicit generated fixtures. No roster-name, country or third-party grade prior.
// A zero offset is each player's existing decision, never a replacement OVR.
export const benchOnly = new Set<Key>([
  "skater.primaryDistribution",
  "goalie.stopping",
  "skater.learning",
  "skater.leadership",
  "goalie.learning",
  "goalie.leadership",
]);
export function synthetic(
  setup: Setup,
  options: {
    seed: number;
    arm: "unknown" | "neutral" | "cohort" | "single";
    key?: Key;
    direction?: 1 | -1;
    side?: 0 | 1;
  },
): SkillVector {
  if (
    !Number.isSafeInteger(options.seed) ||
    (options.arm === "single" && !keys.includes(options.key!))
  )
    throw Error("Synthetic recipe");
  return {
    version: 3,
    players: setup.teams.flatMap((t, i) =>
      t.players.map((p) => {
        const skills: Partial<Record<Key, Grade>> = {};
        for (const key of keys) {
          if ((p.position === "G") !== key.startsWith("goalie.")) continue;
          if (
            options.arm === "unknown" ||
            benchOnly.has(key) ||
            (options.arm === "single" && (key !== options.key || i !== (options.side ?? 0)))
          ) {
            skills[key] = { kind: "unknown" };
            continue;
          }
          let h = options.seed | 0;
          for (const c of p.id + "|" + key) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
          const value =
            50 +
            (options.arm === "neutral"
              ? 0
              : options.arm === "single"
                ? 10 * (options.direction ?? 1)
                : ((h >>> 0) % 21) - 10);
          skills[key] = { kind: "fictional-prior", low: value - 25, value, high: value + 25 };
        }
        return { player: p.id, skills };
      }),
    ),
  };
}
export type Reads = Record<string, { calls: number; changed: number }>;
let counts: Reads = {};
export function takeReads() {
  const prev = counts;
  counts = {};
  return prev;
}
export function inputs(s: Setup & { lab?: { vector: SkillVector } }) {
  if (!s.lab) throw Error("Private packet missing");
  const lookup = compile(s, s.lab.vector);
  const table = new Map<string, Record<string, number>>();
  for (const p of s.teams.flatMap((t) => t.players)) {
    const values: Record<string, number> = Object.create(null);
    for (const id of keys) {
      if ((p.position === "G") !== id.startsWith("goalie.") || benchOnly.has(id)) continue;
      const value = lookup(p.id, id);
      values[id.slice(id.indexOf(".") + 1)] =
        value === undefined ? 0 : Math.max(-1, Math.min(1, (value - 50) / 25));
    }
    table.set(p.id, values);
  }
  return (p: { id: string; goalie: boolean }, key: string) => {
    const delta = table.get(p.id)?.[key];
    if (delta === undefined) throw Error("Invalid player route " + p.id + " " + key);
    const name = (p.goalie ? "goalie." : "skater.") + key;
    const metric = (counts[name] ??= { calls: 0, changed: 0 });
    metric.calls++;
    if (delta !== 0) metric.changed++;
    return delta;
  };
}
