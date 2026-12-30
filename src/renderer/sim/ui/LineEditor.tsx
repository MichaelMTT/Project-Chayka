import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  tacticChoices,
  type Tactics,
  type Lines,
  type PlayerSheet,
  type Position,
} from "../engine/contract.mts";
import type { LineSlot } from "../franchise/lines.mts";
import { isTryout } from "../franchise/affiliate.mts";
import { overallAs } from "../franchise/core.mts";
import { atPosition, listedPositions } from "../franchise/positions.mts";
import { Energy, Rating, Tabs } from "./parts";
import { formation, type Marker } from "./formation.mts";
import { UnitIce } from "./UnitIce";
import "./lines.css";

const groups = {
  forwards: { title: "Forward lines", unit: "Line", spots: ["LW", "C", "RW"] },
  defence: { title: "Defence pairs", unit: "Pair", spots: ["LD", "RD"] },
  powerPlay: {
    title: "Power-play units",
    unit: "Unit",
    spots: ["Point", "Flank 1", "Bumper", "Flank 2", "Net front"],
  },
  penaltyKill: { title: "Penalty-kill units", unit: "Unit", spots: ["F", "F", "D", "D"] },
  extra: {
    title: "Extra-attacker unit",
    unit: "",
    spots: ["LW", "C", "RW", "Point", "Net front", "Extra attacker"],
  },
  goalies: { title: "Goalies", unit: "", spots: ["Starter", "Backup"] },
} as const;
type Group = keyof typeof groups;
type Spot = { group: Group; unit: number; at: number };
type LinePlayer = PlayerSheet & { alternate?: Position };

const views = {
  "Even strength": ["forwards", "defence", "goalies"],
  "Power play": ["powerPlay"],
  "Penalty kill": ["penaltyKill"],
  "Goalie pulled": ["extra"],
} as const satisfies Record<string, readonly Group[]>;
type View = keyof typeof views;

const roleNames: Record<string, string> = {
  LW: "Left wing",
  C: "Centre",
  RW: "Right wing",
  LD: "Left defence",
  RD: "Right defence",
  F: "Forward",
  D: "Defence",
};
const positions = ["LW", "C", "RW", "LD", "RD", "F", "D"] as const;
const unitOf = (l: Lines, s: Spot): string[] =>
  s.group === "goalies" ? l.goalies : s.group === "extra" ? (l.extra ?? []) : l[s.group][s.unit];
const special = (g: Group) => g === "powerPlay" || g === "penaltyKill" || g === "extra";
const slotKey = (s: Spot) => [s.group, s.unit, s.at].join("-");
const slotName = ({ group, unit, at }: Spot) => {
  const g = groups[group];
  const role = g.spots[at];
  if (group === "penaltyKill")
    return `Unit ${unit + 1}, ${at < 2 ? "forward" : "defender"} ${(at % 2) + 1}`;
  const name = (roleNames[role] ?? role).toLowerCase();
  return g.unit ? `${g.unit} ${unit + 1}, ${name}` : name;
};

/** The franchise lineup and the live bench use the same replacements and swaps. */
export function LineEditor({
  lines,
  players,
  energy,
  onChange,
  onPoint,
  picture,
  locks = [],
  onLock,
  systems,
  unavailable = [],
}: {
  lines: Lines;
  systems?: { tactics: Tactics; change: (next: Partial<Tactics>) => void; following: boolean };
  players: LinePlayer[];
  energy?: Record<string, number> | null;
  onChange: (l: Lines) => void;
  picture?: (id: string) => ReactNode;
  onPoint?: (id: string) => void;
  locks?: readonly (LineSlot & { name: string; reason: string; playerId: string })[];
  onLock?: (slot: LineSlot, id: string | null) => boolean;
  unavailable?: readonly { id: string; name: string; position: string; reason: string }[];
}) {
  const [held, hold] = useState<Spot | null>(null);
  const [candidate, setCandidate] = useState("");
  const [view, setView] = useState<View>("Even strength");
  const [diagram, setDiagram] = useState(true);
  const situation =
    view === "Power play" ? "powerPlay" : view === "Penalty kill" ? "penaltyKill" : null;
  const marks = systems && situation && diagram ? formation(situation, systems.tactics) : null;
  const [announcement, announce] = useState("");
  const drag = useRef<string | null>(null);
  const cards = useRef(new Map<string, HTMLButtonElement>());
  // Restore focus after the picker has gone and before the next paint. A
  // zoomed rink may have scrolled to the picker, away from the original skater.
  const restore = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (held || !restore.current) return;
    const button = cards.current.get(restore.current);
    restore.current = null;
    button?.focus({ preventScroll: true });
    if (button?.classList.contains("unit-skater"))
      button.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  }, [held]);
  const by = new Map(players.map((p) => [p.id, p]));
  const dressed = new Set([...lines.forwards.flat(), ...lines.defence.flat(), ...lines.goalies]);
  const spare = players.filter((p) => !dressed.has(p.id));
  const chosen = held && by.get(unitOf(lines, held)[held.at]);
  const choosing = held ? slotName(held) : "";
  const lockAt = (s: Spot) =>
    locks.find((lock) => lock.unit === s.group && lock.row === s.unit && lock.slot === s.at);
  const selectedLock = held && lockAt(held);
  const selectedSlot: LineSlot | null =
    held && (held.group === "forwards" || held.group === "defence")
      ? { unit: held.group, row: held.unit, slot: held.at }
      : null;
  const canLock =
    selectedSlot &&
    chosen &&
    !isTryout(chosen.id) &&
    atPosition({ position: chosen.position }, selectedSlot.unit === "forwards" ? "F" : "D");
  const canPlay = (s: Spot, id: string) => {
    const p = by.get(id);
    return (
      p &&
      (p.position === "G") === (s.group === "goalies") &&
      (!special(s.group) || dressed.has(id))
    );
  };

  function close(spot?: Spot) {
    restore.current = spot ? slotKey(spot) : null;
    hold(null);
    setCandidate("");
  }

  function put(target: Spot, id: string, returnFocus = false) {
    if (!canPlay(target, id)) return;
    const next = structuredClone(lines);
    const unit = unitOf(next, target);
    const old = unit[target.at];
    if (old === id) return close(returnFocus ? target : undefined);
    if (target.group === "extra") next.extra = unit;
    // A player can take one even-strength spot and one spot per special-teams unit.
    const area =
      target.group === "forwards" || target.group === "defence"
        ? [...next.forwards, ...next.defence]
        : target.group === "goalies"
          ? [next.goalies]
          : [unit];
    for (const u of area) {
      const k = u.indexOf(id);
      if (k >= 0) u[k] = old;
    }
    unit[target.at] = id;
    const newDressed = new Set([...next.forwards.flat(), ...next.defence.flat()]);
    if ((target.group === "forwards" || target.group === "defence") && !newDressed.has(old))
      // A scratch who dresses takes over the outgoing skater's special-teams spots.
      for (const u of [
        ...next.powerPlay,
        ...next.penaltyKill,
        ...(next.extra ? [next.extra] : []),
      ]) {
        const k = u.indexOf(old);
        if (k >= 0) u[k] = u.includes(id) ? [...newDressed].find((x) => !u.includes(x))! : id;
      }
    onChange(next);
    onPoint?.(id);
    announce(`${by.get(id)?.name} in ${slotName(target)}.`);
    close(returnFocus ? target : undefined);
  }

  function press(s: Spot) {
    if (held && slotKey(held) === slotKey(s)) return close();
    const from = held && unitOf(lines, held)[held.at];
    if (from && canPlay(s, from)) return put(s, from);
    hold(s);
    setCandidate("");
  }

  const renderSlot = (s: Spot, role: string, mark?: Marker) => {
    const p = by.get(unitOf(lines, s)[s.at]);
    const key = slotKey(s);
    const lock = lockAt(s);
    const lockText = !lock
      ? ""
      : lock.reason
        ? `Covering for ${lock.name} (${lock.reason}). Spot locked.`
        : "Locked";
    const slotPosition = positions.find((pos) => pos === role);
    const shifted = p && slotPosition && !atPosition(p, slotPosition);
    const native = p && listedPositions(p);
    const faceoffs = p && (role === "C" || p.position === "C" || p.alternate === "C");
    return (
      <button
        key={key}
        ref={(element) => {
          if (element) cards.current.set(key, element);
          else cards.current.delete(key);
        }}
        type="button"
        className={mark ? "le-spot unit-skater" : "le-spot lineup-card"}
        style={mark ? { left: mark.left + "%", top: mark.top + "%" } : undefined}
        data-label={mark?.label}
        data-role={role}
        aria-pressed={held !== null && slotKey(held) === key}
        aria-label={`${slotName(s)}: ${p?.name ?? "empty"}${native ? ", " + native : ""}${shifted ? ", out of position" : ""}${faceoffs ? ", faceoff rating " + p.ratings.faceoffs : ""}${lockText ? ", " + lockText : ""}`}
        title={
          p
            ? `${mark ? slotName(s) + " · " : ""}${p.name} · ${native}${shifted ? " · Out of position" : ""}`
            : undefined
        }
        data-locked={lock ? true : undefined}
        data-shifted={shifted || undefined}
        draggable={!!p}
        onDragStart={(e) => {
          if (!p || e.currentTarget.matches(":disabled")) return e.preventDefault();
          drag.current = p.id;
          e.dataTransfer.setData("text/plain", p.name);
          e.dataTransfer.effectAllowed = "move";
        }}
        onDragEnd={() => (drag.current = null)}
        onDragOver={(e) => {
          if (!drag.current || !canPlay(s, drag.current)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
        }}
        onDrop={(e) => {
          if (!drag.current) return;
          e.preventDefault();
          put(s, drag.current);
          drag.current = null;
        }}
        onClick={() => {
          if (p && !held) onPoint?.(p.id);
          press(s);
        }}
        onMouseEnter={() => !held && !drag.current && p && onPoint?.(p.id)}
        onFocus={() => !held && p && onPoint?.(p.id)}
      >
        {mark ? (
          <>
            <span>{p?.number ?? "–"}</span>
            <span className="unit-surname">
              {p?.name.split(" ").slice(1).join(" ") || p?.name || "Empty"}
            </span>
          </>
        ) : (
          <>
            <span className="lineup-card-role">{role}</span>
            {p && picture && (
              <span className="lineup-portrait" aria-hidden="true">
                {picture(p.id)}
              </span>
            )}
            <span className="lineup-player-name">{p?.name ?? "Empty"}</span>
            {p && (
              <>
                <Rating v={overallAs(p.ratings, p.position)} />
                <span className="lineup-card-meta">
                  <b>{native}</b>
                  {lock && <strong className="lineup-lock">{lockText}</strong>}
                  {shifted && <span title="Out of position">OOP</span>}
                  {faceoffs && <span title="Faceoff rating">FO {p.ratings.faceoffs}</span>}
                </span>
                {energy && p.position !== "G" && <Energy value={energy[p.id]} />}
              </>
            )}
          </>
        )}
      </button>
    );
  };

  const options = held
    ? players
        .filter((p) => canPlay(held, p.id) && p.id !== chosen?.id)
        .sort((a, b) => overallAs(b.ratings, b.position) - overallAs(a.ratings, a.position))
    : [];
  const playerOption = (p: LinePlayer) => (
    <option key={p.id} value={p.id}>
      {p.name} · {listedPositions(p)} · {overallAs(p.ratings, p.position)}
    </option>
  );

  return (
    <div
      role="region"
      className="lineup-editor"
      aria-label="Lineup editor"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !held) return;
        e.preventDefault();
        e.stopPropagation();
        close(held);
      }}
    >
      <div className="lineup-controls">
        <div className="lineup-situations">
          <Tabs
            label="Game situation"
            list={Object.keys(views) as View[]}
            names={{ "Goalie pulled": "Extra attacker" }}
            value={view}
            onChange={(v) => {
              close();
              setView(v);
            }}
          />
          {systems && situation && (
            <div className="unit-settings">
              <label>
                {systems.following ? "Following NHL" : "System"}{" "}
                <select
                  aria-label={view + " system"}
                  title={
                    systems.following
                      ? "Changing this system gives the affiliate its own systems."
                      : undefined
                  }
                  value={systems.tactics[situation]}
                  onChange={(e) => {
                    const next = tacticChoices[situation].find((x) => x === e.target.value);
                    if (!next) return;
                    close();
                    systems.change({ [situation]: next });
                    announce(view + " system changed to " + next + ".");
                  }}
                >
                  {tacticChoices[situation].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => {
                  close();
                  setDiagram(!diagram);
                }}
              >
                {diagram ? "List view" : "Rink view"}
              </button>
            </div>
          )}
        </div>
        <div className="lineup-edit-track">
          {held ? (
            <div className="lineup-picker" aria-label="Change lineup spot">
              <label className="lineup-picker-label">
                <span>
                  <b>{choosing}</b>
                  {chosen && ` · ${chosen.name}`}
                </span>
                <select
                  key={slotKey(held)}
                  autoFocus
                  aria-label={`Replacement for ${choosing}`}
                  value={candidate}
                  onChange={(e) => setCandidate(e.target.value)}
                >
                  <option value="">Choose player</option>
                  {options.some((p) => dressed.has(p.id)) && (
                    <optgroup label={special(held.group) ? "Dressed skaters" : "Dressed players"}>
                      {options.filter((p) => dressed.has(p.id)).map(playerOption)}
                    </optgroup>
                  )}
                  {options.some((p) => !dressed.has(p.id)) && (
                    <optgroup label="Healthy scratches">
                      {options.filter((p) => !dressed.has(p.id)).map(playerOption)}
                    </optgroup>
                  )}
                </select>
              </label>
              {onLock && selectedSlot && (selectedLock || canLock) && (
                <button
                  type="button"
                  aria-label={`${selectedLock ? "Unlock" : "Lock"} ${selectedLock?.name ?? chosen?.name} at ${choosing}`}
                  title={
                    selectedLock
                      ? "Release this spot for automatic changes"
                      : "Keep this player here when you use Best lines"
                  }
                  onClick={() => {
                    if (!onLock(selectedSlot, selectedLock ? null : chosen!.id)) return;
                    announce(
                      `${choosing} ${selectedLock ? "unlocked" : "locked for " + chosen?.name}.`,
                    );
                    close(held);
                  }}
                >
                  {selectedLock ? "Unlock" : "Lock"}
                </button>
              )}
              <button
                type="button"
                disabled={!candidate}
                onClick={() => put(held, candidate, true)}
              >
                Apply
              </button>
              <button type="button" onClick={() => close(held)}>
                Cancel
              </button>
            </div>
          ) : (
            <p className="fx-muted">
              {marks
                ? situation === "powerPlay"
                  ? "Drag to swap or select a skater to replace. Only dressed skaters are eligible."
                  : "Puck at the point. Drag to swap or select a skater to replace."
                : onLock && view === "Even strength"
                  ? "Select a skater to lock or replace. Drag to swap. Moving a locked player releases the spot."
                  : "Drag players to swap, or select a spot to choose a replacement."}
              {!marks && view !== "Even strength" && " Only dressed skaters are eligible."}
            </p>
          )}
        </div>
      </div>
      <p className="sr-only" role="status">
        {announcement}
      </p>
      <div className="le-board" data-even={view === "Even strength" || undefined}>
        {views[view].map((group) => {
          const g = groups[group];
          const units = group === "goalies" || group === "extra" ? 1 : lines[group].length;
          return (
            <div
              key={group}
              role="group"
              aria-label={g.title}
              className="lineup-unit-group"
              data-group={group}
            >
              {marks && situation ? (
                <div className="unit-rinks">
                  {Array.from({ length: units }, (_, unit) => (
                    <div
                      key={unit}
                      role="group"
                      aria-label={view + " unit " + (unit + 1) + ", " + systems?.tactics[situation]}
                      className="unit-zone"
                    >
                      <h2>
                        {situation === "powerPlay" ? "PP" : "PK"} {unit + 1}{" "}
                        <span>
                          {situation === "powerPlay" ? "5 on 4 · Attack ↑" : "4 on 5 · Defend ↓"}
                        </span>
                      </h2>
                      <div className="unit-ice">
                        <UnitIce unit={situation} />
                        {g.spots.map((role, at) =>
                          renderSlot({ group, unit, at }, role, marks[at]),
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <h2>{g.title}</h2>
                  {Array.from({ length: units }, (_, unit) => (
                    <div
                      key={unit}
                      className="lineup-unit"
                      role="group"
                      aria-label={g.unit ? `${g.unit} ${unit + 1}` : g.title}
                      style={
                        {
                          "--roles": g.spots.length,
                          "--wrap-roles": Math.ceil(g.spots.length / 2),
                        } as CSSProperties
                      }
                    >
                      {g.unit && (
                        <span className="lineup-unit-index" aria-hidden="true">
                          {unit + 1}
                        </span>
                      )}
                      <div className="lineup-unit-cards">
                        {g.spots.map((role, at) => renderSlot({ group, unit, at }, role))}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          );
        })}
      </div>
      {view === "Even strength" && (spare.length > 0 || unavailable.length > 0) && (
        <div className="lineup-availability">
          {spare.length > 0 && (
            <section>
              <h2>
                Healthy scratches <span>{spare.length}</span>
              </h2>
              <ul>
                {spare.map((p) => (
                  <li key={p.id}>
                    <b>{p.name}</b>
                    <span>{listedPositions(p)}</span>
                    <Rating v={overallAs(p.ratings, p.position)} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {unavailable.length > 0 && (
            <section>
              <h2>
                Unavailable <span>{unavailable.length}</span>
              </h2>
              <ul>
                {unavailable.map((p) => (
                  <li key={p.id}>
                    <b>{p.name}</b>
                    <span>{p.position}</span>
                    <span>{p.reason}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
