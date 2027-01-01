// Offline projection of already disclosed scouting ranges. Only synthetic
// reports exercise this contract. It does not authorize a source, convert
// a measured rate into a grade, or accept the simulation's skill vector.
import { catalogue } from "./skillCatalogue.mjs";

const pillars = ["Offense", "Defense", "Physicals", "Intangibles"] as const;
type Pillar = (typeof pillars)[number];
type Position = "C" | "LW" | "RW" | "LD" | "RD" | "G";
type Range = Readonly<{ low: number; high: number }>;
export type SkillView = Readonly<{
  viewer: string;
  player: string;
  position: Position;
  asOf: string;
}>;
export type ScoutRange = Omit<SkillView, "asOf"> &
  Range &
  Readonly<{
    kind: "scout-range";
    visible: true;
    version: string;
    skill: string;
    date: string;
  }>;
type Role = "Sniper" | "Playmaker" | "Two-way" | "Shutdown" | "Goalie" | "Puck-moving goalie";
type Weights = Record<string, number>;
export type Projection = {
  evidence: Array<
    { skill: string; pillar: Pillar } & (
      { label: "Unknown" } | { label: "Scout estimate"; date: string; range: Range }
    )
  >;
  categories: Record<Pillar, Range | null>;
  roles: Array<{ name: Role; fit: Range | null }>;
};

function day(value: string) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d$/.test(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(value)
    ? time / 86400000
    : null;
}

// Illustrative weights only. Rank choices separately from the four pillar
// summaries. No bonuses or imputation from a different role or position.
function profiles(position: Position): Array<[Role, Weights]> {
  if (position === "G")
    return [
      ["Goalie", { positioning: 3, tracking: 3, reboundControl: 2, lateralSpeed: 2 }],
      ["Puck-moving goalie", { puckHandling: 3, outlet: 3, positioning: 2, tracking: 2 }],
    ];
  const d = position === "LD" || position === "RD";
  return [
    [
      "Sniper",
      d
        ? { slapAccuracy: 4, slapPower: 3, offensiveAwareness: 2, puckControl: 1 }
        : { wristAccuracy: 4, snapAccuracy: 3, offensiveAwareness: 2, puckControl: 1 },
    ],
    ["Playmaker", { passing: 5, offensiveAwareness: 3, puckControl: 2 }],
    [
      "Two-way",
      {
        passing: 2,
        defensiveAwareness: d ? 4 : 3,
        offensiveAwareness: 2,
        interception: 2,
        ...(position === "C" ? { faceoffs: 2 } : {}),
      },
    ],
    [
      "Shutdown",
      { gapControl: d ? 4 : 2, stickChecking: 2, defensiveAwareness: 3, netFront: d ? 2 : 1 },
    ],
  ];
}

const fields = [
  "date",
  "high",
  "kind",
  "low",
  "player",
  "position",
  "skill",
  "version",
  "viewer",
  "visible",
];
function safeRow(row: ScoutRange) {
  // Reject additional fields (including true value), getters and inherited
  // payloads before consuming any numeric evidence.
  return (
    !!row &&
    typeof row === "object" &&
    Object.getPrototypeOf(row) === Object.prototype &&
    Reflect.ownKeys(row).length === fields.length &&
    fields.every((key) => Object.hasOwn(Object.getOwnPropertyDescriptor(row, key) ?? {}, "value"))
  );
}

export function viewSkills(view: SkillView, reports: readonly ScoutRange[]): Projection {
  const { viewer, player, position, asOf } = view;
  const today = day(asOf);
  if (
    today === null ||
    typeof viewer !== "string" ||
    !viewer.trim() ||
    typeof player !== "string" ||
    !player.trim() ||
    !["C", "LW", "RW", "LD", "RD", "G"].includes(position) ||
    !Array.isArray(reports)
  )
    throw Error("Invalid scouting view");
  const scope = position === "G" ? "goalie" : "skater";
  const specs = catalogue.entries.filter(
    (s) =>
      s.scope === scope &&
      s.evidence !== "context" &&
      (s.id !== "skater.faceoffs" || position === "C"),
  );
  const allowed = new Set(specs.map((s) => s.id));
  const seen = new Map<string, Range & { at: number }>();
  for (const r of reports) {
    if (
      !safeRow(r) ||
      r.visible !== true ||
      r.kind !== "scout-range" ||
      r.version !== catalogue.version ||
      r.viewer !== viewer ||
      r.player !== player ||
      r.position !== position ||
      !allowed.has(r.skill)
    )
      continue;
    const at = day(r.date);
    if (at === null || at > today || today - at > 365) continue;
    const { low, high } = r;
    if (!Number.isInteger(low) || !Number.isInteger(high) || low < 1 || low >= high || high > 99)
      continue;
    const previous = seen.get(r.skill);
    if (!previous || at > previous.at) seen.set(r.skill, { at, low, high });
    else if (at === previous.at)
      seen.set(r.skill, {
        at,
        low: Math.min(low, previous.low),
        high: Math.max(high, previous.high),
      });
  }
  function combine(weights: Weights): Range | null {
    let low = 0,
      high = 0,
      total = 0;
    for (const [key, w] of Object.entries(weights)) {
      const row = seen.get(scope + "." + key);
      if (!row) return null;
      low += row.low * w;
      high += row.high * w;
      total += w;
    }
    return total ? { low: Math.floor(low / total), high: Math.ceil(high / total) } : null;
  }
  const categories = {} as Projection["categories"];
  for (const p of pillars) {
    const members = specs
      .filter((s) => s.category === p)
      .map((s) => [s.id.slice(scope.length + 1), 1]);
    categories[p] = combine(Object.fromEntries(members));
  }
  const roles = profiles(position).map(([name, weights]) => ({ name, fit: combine(weights) }));
  roles.sort((a, b) => (b.fit?.low ?? -1) - (a.fit?.low ?? -1));
  const evidence: Projection["evidence"] = specs.map((s) => {
    const row = seen.get(s.id);
    const base = { skill: s.id, pillar: s.category as Pillar };
    if (!row) return { ...base, label: "Unknown" };
    return {
      ...base,
      label: "Scout estimate",
      date: new Date(row.at * 86400000).toISOString().slice(0, 10),
      range: { low: row.low, high: row.high },
    };
  });
  return { categories, roles, evidence };
}
