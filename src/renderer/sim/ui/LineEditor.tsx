import { useState, type ReactNode } from "react";
import type { Lines, PlayerSheet } from "../engine/contract.mts";
import { overallAs } from "../franchise/core.mts";
import { Energy, Rating, Tabs } from "./parts";

type Spot = {
  group: "forwards" | "defence" | "powerPlay" | "penaltyKill" | "extra" | "goalies";
  unit: number;
  at: number;
};
const groups = {
  forwards: { title: "Forward lines", unit: "Line", spots: ["LW", "C", "RW"] },
  defence: { title: "Defence pairs", unit: "Pair", spots: ["LD", "RD"] },
  powerPlay: {
    title: "Power play",
    unit: "Unit",
    spots: ["Point", "Left", "Bumper", "Right", "Net"],
  },
  penaltyKill: { title: "Penalty kill", unit: "Unit", spots: ["F", "F", "D", "D"] },
  extra: {
    title: "Goalie pulled",
    unit: "",
    spots: ["LW", "C", "RW", "Point", "Net", "Extra"],
  },
  goalies: { title: "Goalies", unit: "", spots: ["Starter", "Backup"] },
} as const;
const views = {
  "Even strength": ["forwards", "defence", "goalies"],
  "Power play": ["powerPlay"],
  "Penalty kill": ["penaltyKill"],
  "Goalie pulled": ["extra"],
} as const satisfies Record<string, readonly Spot["group"][]>;
type View = keyof typeof views;
const about: Record<View, string> = {
  "Even strength":
    "Any healthy skater on the roster can play here. Playing out of position costs overall.",
  "Power play": "Only skaters who are on a line or pair can play here.",
  "Penalty kill": "Only skaters who are on a line or pair can play here.",
  "Goalie pulled":
    "These six play when your goalie leaves for an extra attacker. Only skaters who are on a line or pair.",
};
const unitOf = (l: Lines, s: Spot): string[] =>
  s.group === "goalies" ? l.goalies : s.group === "extra" ? (l.extra ?? []) : l[s.group][s.unit];
const special = (g: Spot["group"]) => g === "powerPlay" || g === "penaltyKill" || g === "extra";
const same = (a: Spot | null, b: Spot) =>
  !!a && a.group === b.group && a.unit === b.unit && a.at === b.at;

/** Pick a spot, then the player who takes it. Drag works too. Two players in the same group swap. */
export function LineEditor({
  lines,
  players,
  energy,
  onChange,
  scratches = true,
  onPoint,
  picture,
}: {
  lines: Lines;
  players: PlayerSheet[];
  energy?: Record<string, number> | null;
  onChange: (l: Lines) => void;
  scratches?: boolean;
  /** The photo beside a name, where the page knows the players */
  picture?: (id: string) => ReactNode;
  /** Tells which player the pointer or the keyboard is on */
  onPoint?: (id: string) => void;
}) {
  const [held, hold] = useState<Spot | null>(null);
  const [view, setView] = useState<View>("Even strength");
  const by = new Map(players.map((p) => [p.id, p]));
  function put(target: Spot, id: string) {
    const next = structuredClone(lines);
    const unit = unitOf(next, target),
      old = unit[target.at];
    if (old === id) return hold(null);
    // Even strength allows one spot each. A special-teams unit only checks itself.
    const area =
      target.group === "forwards" || target.group === "defence"
        ? [...next.forwards, ...next.defence]
        : target.group === "goalies"
          ? [next.goalies]
          : [unit];
    for (const u of area as string[][]) {
      const k = u.indexOf(id);
      if (k >= 0) u[k] = old;
    }
    unit[target.at] = id;
    const dressed = new Set([...next.forwards.flat(), ...next.defence.flat()]);
    if ((target.group === "forwards" || target.group === "defence") && !dressed.has(old))
      // The player coming in takes over any special-teams spot of the one going out.
      for (const u of [...next.powerPlay, ...next.penaltyKill, next.extra ?? []]) {
        const k = u.indexOf(old);
        if (k >= 0) u[k] = u.includes(id) ? [...dressed].find((x) => !u.includes(x))! : id;
      }
    onChange(next);
    hold(null);
  }
  function press(s: Spot) {
    if (!held) return hold(s);
    if (same(held, s)) return hold(null);
    const id = unitOf(lines, held)[held.at];
    if ((by.get(id)?.position === "G") !== (s.group === "goalies")) return hold(s);
    put(s, id);
  }
  const dressed = new Set([...lines.forwards.flat(), ...lines.defence.flat(), ...lines.goalies]);
  const spare = players.filter((p) => !dressed.has(p.id));
  const cell = (s: Spot, title: string) => {
    const p = by.get(unitOf(lines, s)[s.at]);
    const shifted = p && /^[LR]?[WCD]$/.test(title) && p.position !== title;
    const placement = shifted ? p.position + " playing " + title : undefined;
    return (
      <button
        key={s.group + s.unit + s.at}
        className="le-spot"
        aria-pressed={same(held, s)}
        title={placement}
        aria-label={`${title}: ${p?.name ?? "empty"}${placement ? ", " + placement : ""}`}
        data-empty={!p || undefined}
        draggable
        onDragStart={() => hold(s)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (held) press(s);
        }}
        onClick={() => {
          if (p) onPoint?.(p.id);
          press(s);
        }}
        onMouseEnter={() => !held && p && onPoint?.(p.id)}
        onFocus={() => !held && p && onPoint?.(p.id)}
      >
        {picture && p && picture(p.id)}
        <small>{shifted ? p.position + "→" + title : title}</small>
        <span>{p ? p.name.replace(/^(\S)\S* (?=\S)/, "$1. ") : "Empty"}</span>
        {p && <Rating v={overallAs(p.ratings, p.position)} />}
        {p && energy && p.position !== "G" && <Energy value={energy[p.id]} />}
      </button>
    );
  };
  const choices = held
    ? players.filter(
        (p) =>
          (p.position === "G") === (held.group === "goalies") &&
          (special(held.group) ? dressed.has(p.id) : true),
      )
    : [];
  return (
    <div
      className="le"
      data-photos={!!picture || undefined}
      onKeyDown={(e) => e.key === "Escape" && hold(null)}
    >
      <div className="le-top">
        <Tabs
          label="Units"
          list={Object.keys(views) as View[]}
          value={view}
          onChange={(v) => {
            hold(null);
            setView(v);
          }}
        />
        <p className="fx-muted">{about[view]}</p>
      </div>
      {views[view].map((group) => {
        const g = groups[group];
        const units =
          group === "goalies"
            ? [lines.goalies]
            : group === "extra"
              ? [lines.extra ?? []]
              : lines[group];
        return (
          <section key={group} className="le-group" data-group={group}>
            <h3>{g.title}</h3>
            {units.map((_, unit) => (
              <div
                key={unit}
                className="le-unit"
                style={{
                  gridTemplateColumns: `${g.unit ? "1.4rem " : ""}repeat(${g.spots.length > 5 ? 3 : g.spots.length},minmax(0,1fr))`,
                }}
              >
                {g.unit && <b aria-label={`${g.unit} ${unit + 1}`}>{unit + 1}</b>}
                {g.spots.map((title, at) => cell({ group, unit, at }, title))}
              </div>
            ))}
          </section>
        );
      })}
      {scratches && spare.length > 0 && !special(views[view][0]) && (
        <section className="le-scratches">
          <h3>Scratches</h3>
          {picture ? (
            <ul className="le-spare">
              {spare.map((p) => (
                <li key={p.id} onMouseEnter={() => !held && onPoint?.(p.id)}>
                  {picture(p.id)}
                  <span>{p.name}</span>
                  <small>{p.position}</small>
                  <Rating v={overallAs(p.ratings, p.position)} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="fx-muted">{spare.map((p) => `${p.name} (${p.position})`).join(", ")}</p>
          )}
        </section>
      )}
      {held && (
        <div className="le-choose">
          <label>
            Replace {by.get(unitOf(lines, held)[held.at])?.name ?? "empty spot"} with{" "}
            <select autoFocus value="" onChange={(e) => put(held, e.target.value)}>
              <option value="">Choose a player</option>
              {[...choices]
                .sort((a, b) => overallAs(b.ratings, b.position) - overallAs(a.ratings, a.position))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}, {p.position}, {overallAs(p.ratings, p.position)}
                    {dressed.has(p.id) ? "" : ", scratched"}
                  </option>
                ))}
            </select>
          </label>
          <button onClick={() => hold(null)}>Cancel</button>
        </div>
      )}
    </div>
  );
}
