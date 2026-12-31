import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type ReactNode,
} from "react";
import { tacticChoices, type Tactics, type Lines, type PlayerSheet } from "../engine/contract.mts";
import type { LineSlot } from "../franchise/lines.mts";
import { isTryout } from "../franchise/affiliate.mts";
import { overallAs } from "../franchise/core.mts";
import { atPosition, listedPositions } from "../franchise/positions.mts";
import { Energy, Rating, Tabs } from "./parts";
import { formation, type Marker } from "./formation.mts";
import { shortUnits } from "../franchise/unitLines.mts";
import { unitOf, special, replaceSpot, slotRating, type Spot } from "./lineupChanges.mts";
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
  threeOnThree: {
    title: shortUnits.threeOnThree.name,
    unit: "Unit",
    spots: shortUnits.threeOnThree.spots,
  },
  fourOnFour: {
    title: shortUnits.fourOnFour.name,
    unit: "Unit",
    spots: shortUnits.fourOnFour.spots,
  },
  powerPlayFour: {
    title: shortUnits.powerPlayFour.name,
    unit: "Unit",
    spots: shortUnits.powerPlayFour.spots,
  },
  penaltyKillThree: {
    title: shortUnits.penaltyKillThree.name,
    unit: "Unit",
    spots: shortUnits.penaltyKillThree.spots,
  },
  extra: {
    title: "Extra-attacker unit",
    unit: "",
    spots: ["LW", "C", "RW", "Point", "Net front", "Extra attacker"],
  },
  goalies: { title: "Goalies", unit: "", spots: ["Starter", "Backup"] },
} as const;
type Group = keyof typeof groups;
type LinePlayer = PlayerSheet;

const views = {
  "Even strength": ["forwards", "defence", "goalies"],
  "Power play": ["powerPlay"],
  "Penalty kill": ["penaltyKill"],
  "3 on 3": ["threeOnThree"],
  "4 on 4": ["fourOnFour"],
  "4 on 3 PP": ["powerPlayFour"],
  "3-man PK": ["penaltyKillThree"],
  "Goalie pulled": ["extra"],
} as const satisfies Record<string, readonly Group[]>;
type View = keyof typeof views;

const roleNames: Record<string, string> = {
  LW: "Left wing",
  C: "Centre",
  RW: "Right wing",
  LD: "Left defence",
  RD: "Right defence",
  W: "Wing",
  F: "Forward",
  D: "Defence",
};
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
  onProfile,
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
  onProfile?: (id: string, detail: number) => void;
  locks?: readonly (LineSlot & { name: string; reason: string; playerId: string })[];
  onLock?: (slot: LineSlot, id: string | null) => boolean;
  unavailable?: readonly { id: string; name: string; position: string; reason: string }[];
}) {
  const [held, hold] = useState<Spot | null>(null);
  const [candidate, setCandidate] = useState("");
  const [scratch, setScratch] = useState("");
  const [problem, setProblem] = useState("");
  const [view, setView] = useState<View>("Even strength");
  const [diagram, setDiagram] = useState(true);
  const situation =
    view === "Power play" ? "powerPlay" : view === "Penalty kill" ? "penaltyKill" : null;
  const marks = systems && situation && diagram ? formation(situation, systems.tactics) : null;
  const [announcement, announce] = useState("");
  const drag = useRef<{ id: string; spot: Spot } | null>(null);
  const cards = useRef(new Map<string, HTMLButtonElement>());
  // Restore focus after the picker has gone and before the next paint. A
  // zoomed rink may have scrolled to the picker, away from the original skater.
  const restore = useRef<string | null>(null);
  const scratchTrigger = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    if (held || scratch) return;
    if (!restore.current) {
      scratchTrigger.current?.focus();
      scratchTrigger.current = null;
      return;
    }
    scratchTrigger.current = null;
    const button = cards.current.get(restore.current);
    restore.current = null;
    button?.focus({ preventScroll: true });
    if (button?.closest(".unit-skater"))
      button.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  }, [held, scratch]);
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
    setScratch("");
    setProblem("");
    setCandidate("");
  }

  function put(target: Spot, id: string, returnFocus = false, source?: Spot) {
    if (!canPlay(target, id)) return;
    if (unitOf(lines, target)[target.at] === id) return close(returnFocus ? target : undefined);
    const next = replaceSpot(lines, target, id, source);
    if (!next) {
      setProblem("That swap would repeat a skater on one unit. Choose a different player.");
      return;
    }
    onChange(next);
    onPoint?.(id);
    announce(`${by.get(id)?.name} in ${slotName(target)}.`);
    close(returnFocus ? target : undefined);
  }

  function press(s: Spot) {
    setProblem("");
    if (scratch) {
      if (canPlay(s, scratch)) return put(s, scratch, true);
      onPoint?.(scratch);
      return setProblem(
        by.get(scratch)?.position === "G" ? "Choose a goalie spot." : "Choose a skater spot.",
      );
    }
    if (held && slotKey(held) === slotKey(s)) return close();
    const from = held && unitOf(lines, held)[held.at];
    if (from && canPlay(s, from)) return put(s, from, false, held ?? undefined);
    hold(s);
    setCandidate("");
  }

  const nameButton = (p: { id: string; name: string }, label: string, css: string, s?: Spot) =>
    onProfile && !isTryout(p.id) ? (
      <button
        type="button"
        className={"fx-name " + css}
        title={(held || scratch) && s ? "Choose " + p.name : "Open profile of " + p.name}
        aria-label={(held || scratch) && s ? "Choose " + p.name : "Open profile of " + p.name}
        onClick={(e) => (s && (held || scratch) ? press(s) : onProfile(p.id, e.detail))}
        onFocus={() => !held && !scratch && onPoint?.(p.id)}
      >
        {label}
      </button>
    ) : (
      <span className={css}>{label}</span>
    );

  const renderSlot = (s: Spot, role: string, mark?: Marker) => {
    const p = by.get(unitOf(lines, s)[s.at]);
    const key = slotKey(s);
    const lock = lockAt(s);
    const lockText = !lock
      ? ""
      : lock.reason
        ? `Covering for ${lock.name} (${lock.reason}). Spot locked.`
        : "Locked";
    const native = p && listedPositions(p);
    const grade = p && slotRating(p, s);
    const shifted = grade && grade.penalty > 0;
    const note = shifted
      ? `Out of position, -${grade.penalty}% to ${grade.affected.join(", ")}. Estimated overall ${grade.rating}, normally ${grade.base}.`
      : "";
    const selected = held !== null && slotKey(held) === key;
    const title = p
      ? [slotName(s), p.name, native, note, lockText].filter(Boolean).join(" · ")
      : undefined;
    const attributes = {
      className: mark ? "unit-skater" : "lineup-card",
      style: mark ? { left: mark.left + "%", top: mark.top + "%" } : undefined,
      "data-label": mark?.label,
      "data-role": role,
      "data-locked": lock ? true : undefined,
      "data-shifted": shifted || undefined,
      "data-selected": selected || undefined,
      title,
      draggable: !!p,
      onDragStart: (e: DragEvent<HTMLElement>) => {
        if (!p || e.currentTarget.matches(":disabled")) return e.preventDefault();
        drag.current = { id: p.id, spot: s };
        e.dataTransfer.setData("text/plain", p.name);
        e.dataTransfer.effectAllowed = "move";
      },
      onDragEnd: () => {
        drag.current = null;
      },
      onDragOver: (e: DragEvent<HTMLElement>) => {
        if (!drag.current || !canPlay(s, drag.current.id)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
      },
      onDrop: (e: DragEvent<HTMLElement>) => {
        if (!drag.current) return;
        e.preventDefault();
        put(s, drag.current.id, false, drag.current.spot);
        drag.current = null;
      },
      onMouseEnter: () => !held && !scratch && !drag.current && p && onPoint?.(p.id),
    };
    const controls = {
      type: "button" as const,
      ref: (element: HTMLButtonElement | null) => {
        if (element) cards.current.set(key, element);
        else cards.current.delete(key);
      },
      "aria-pressed": selected,
      "aria-label": `${slotName(s)}: ${p?.name ?? "empty"}${native ? ", " + native : ""}${note ? ", " + note : ""}${lockText ? ", " + lockText : ""}`,
      onClick: () => {
        if (p && !held && !scratch) onPoint?.(p.id);
        press(s);
      },
      onFocus: () => !held && !scratch && p && onPoint?.(p.id),
    };
    const content = mark ? (
      <>
        {p && picture ? (
          <span className="unit-face" aria-hidden="true">
            {picture(p.id)}
            <b>{p.number}</b>
          </span>
        ) : (
          <span>{p?.number ?? "-"}</span>
        )}
        {p && nameButton(p, p.name.split(" ").slice(1).join(" ") || p.name, "unit-surname", s)}
      </>
    ) : (
      <>
        <span className="lineup-card-role">{role}</span>
        {p && picture && (
          <span className="lineup-portrait" aria-hidden="true">
            {picture(p.id)}
          </span>
        )}
        {p ? nameButton(p, p.name, "lineup-player-name", s) : <span>Empty</span>}
        {p && grade && (
          <>
            <Rating v={grade.rating} />
            <span className="lineup-card-meta">
              <b>{native}</b>
              {lock && <strong className="lineup-lock">{lockText}</strong>}
              {shifted && <span title={note}>OOP −{grade.penalty}%</span>}
            </span>
            {energy && p.position !== "G" && <Energy value={energy[p.id]} />}
          </>
        )}
      </>
    );
    // A name opens the profile. The rest of the card is a separate native edit
    // button so keyboard users can reach both without nesting interactive controls.
    return onProfile ? (
      <div key={key} {...attributes}>
        <button {...controls} className="le-spot lineup-hit" />
        {content}
      </div>
    ) : (
      <button key={key} {...attributes} {...controls} className={"le-spot " + attributes.className}>
        {content}
      </button>
    );
  };

  const options = held
    ? players
        .filter((p) => canPlay(held, p.id) && p.id !== chosen?.id)
        .sort((a, b) => slotRating(b, held).rating - slotRating(a, held).rating)
    : [];
  const playerOption = (p: LinePlayer) => {
    const grade = held && slotRating(p, held);
    return (
      <option key={p.id} value={p.id}>
        {p.name} · {listedPositions(p)} · {grade?.rating ?? overallAs(p.ratings, p.position)}
        {grade?.penalty ? " (OOP −" + grade.penalty + "%)" : ""}
      </option>
    );
  };

  return (
    <div
      role="region"
      className="lineup-editor"
      aria-label="Lineup editor"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || (!held && !scratch)) return;
        e.preventDefault();
        e.stopPropagation();
        close(held ?? undefined);
      }}
    >
      <div className="lineup-controls">
        <div className="lineup-situations">
          <Tabs
            label="Game situation"
            list={(Object.keys(views) as View[]).filter((v) => lines[views[v][0]])}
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
          {scratch ? (
            <div className="lineup-picker" role="status">
              <span>
                Dress {by.get(scratch)?.name} · Choose a{" "}
                {by.get(scratch)?.position === "G" ? "goalie" : "skater"} to replace.
              </span>
              <button type="button" autoFocus onClick={() => close()}>
                Cancel
              </button>
            </div>
          ) : held ? (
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
                  <option value="">
                    {special(held.group) ? "Assign a dressed skater" : "Choose player"}
                  </option>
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
                  ? "Drag or select two cards to swap. Use the picker to assign a skater to both units."
                  : "Puck at the point. Drag or select two cards to swap."
                : onLock && view === "Even strength"
                  ? "Select a skater to lock or replace. Drag to swap. Moving a locked player releases the spot."
                  : "Drag players to swap, or select a spot to choose a replacement."}
              {!marks && view !== "Even strength" && " Only dressed skaters are eligible."}
            </p>
          )}
        </div>
      </div>
      {problem && (
        <p className="lineup-problem" role="alert">
          {problem}
        </p>
      )}
      <p className="sr-only" role="status">
        {announcement}
      </p>
      <div className="le-board" data-even={view === "Even strength" || undefined}>
        {views[view].map((group) => {
          const g = groups[group];
          const units = group === "goalies" || group === "extra" ? 1 : (lines[group]?.length ?? 0);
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
                    {nameButton(p, p.name, "lineup-player-name")}
                    <span>{listedPositions(p)}</span>
                    <button
                      type="button"
                      aria-pressed={scratch === p.id}
                      aria-label={"Dress " + p.name}
                      onFocus={() => !held && onPoint?.(p.id)}
                      onClick={(e) => {
                        if (held && canPlay(held, p.id)) return put(held, p.id, true);
                        close();
                        if (scratch !== p.id) {
                          scratchTrigger.current = e.currentTarget;
                          setScratch(p.id);
                          onPoint?.(p.id);
                        }
                      }}
                    >
                      Dress
                    </button>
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
                    {nameButton(p, p.name, "lineup-player-name")}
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
