import { useState, type ReactNode } from "react";
import {
  checkLines,
  defaultTactics,
  instructionChoices,
  sideIndex,
  tacticChoices,
  type Command,
  type GameState,
  type Instruction,
  type Lines,
  type MatchRule,
  type PlayerSheet,
  type Side,
  type Tactics,
  type TeamSheet,
} from "../engine/contract.mts";
import { clock } from "../franchise/records.mts";
import { Pick, Tabs } from "../ui/parts";
import { periodName } from "../analytics/charts";
import type { MatchController } from "./controller.mts";
import { LineEditor } from "../ui/LineEditor";

export const tacticNames: Record<keyof Tactics, string> = {
  forecheck: "Forecheck",
  neutralZone: "Neutral zone",
  coverage: "Defensive coverage",
  offence: "Offensive zone",
  breakout: "Breakout",
  entry: "Zone entry",
  shooting: "Shooting",
  powerPlay: "Power play",
  penaltyKill: "Penalty kill",
  emptyNet: "Pulling the goalie",
  drawAttack: "Faceoff won, attacking zone",
  drawNeutral: "Faceoff won, neutral zone",
  drawOwn: "Faceoff won, own zone",
};
export function TacticsForm({
  value,
  onChange,
}: {
  value: Tactics;
  onChange: (t: Partial<Tactics>) => void;
}) {
  return (
    <div className="mx-tactics">
      {(Object.keys(tacticChoices) as (keyof Tactics)[]).map((k) => (
        <Pick
          key={k}
          label={tacticNames[k]}
          value={value[k] ?? defaultTactics[k]!}
          list={tacticChoices[k] as readonly string[]}
          onChange={(v) => onChange({ [k]: v } as Partial<Tactics>)}
        />
      ))}
    </div>
  );
}
const styleNames: Partial<Record<keyof Instruction, string>> = {
  shooting: "Shooting",
  risk: "Risk",
  physical: "Physical",
  shifts: "Shifts",
};
const iceNames: Partial<Record<keyof Instruction, string>> = {
  evenStrength: "Even strength",
  powerPlay: "Power play",
  penaltyKill: "Penalty kill",
};
export function InstructionTable({
  players,
  value,
  onChange,
  ice,
  onPoint,
  name,
}: {
  players: PlayerSheet[];
  value: Record<string, Instruction>;
  /** Ice time instead of the way to play */
  ice?: boolean;
  /** Tells which player the pointer or the keyboard is on */
  onPoint?: (id: string) => void;
  /** The name with a photo, where the page knows the players */
  name?: (id: string) => ReactNode;
  onChange: (id: string, i: Instruction) => void;
}) {
  const keys = (Object.keys(instructionChoices) as (keyof Instruction)[]).filter(
    (k) => k in iceNames === !!ice,
  );
  return (
    <table className="fx-table mx-instructions fx-spread">
      <thead>
        <tr>
          <th>Player</th>
          {keys.map((k) => (
            <th key={k}>{(ice ? iceNames : styleNames)[k]}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {players
          .filter((p) => p.position !== "G")
          .map((p) => (
            <tr key={p.id} onMouseEnter={() => onPoint?.(p.id)} onFocus={() => onPoint?.(p.id)}>
              <td>
                {name?.(p.id) ?? `${p.number} ${p.name.split(" ").slice(1).join(" ") || p.name}`}
              </td>
              {keys.map((k) => (
                <td key={k}>
                  <select
                    aria-label={`${p.name}, ${k}`}
                    data-set={(value[p.id]?.[k] ?? "Team default") !== "Team default" || undefined}
                    value={value[p.id]?.[k] ?? "Team default"}
                    onChange={(e) =>
                      onChange(p.id, { ...value[p.id], [k]: e.target.value } as Instruction)
                    }
                  >
                    {instructionChoices[k].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </td>
              ))}
            </tr>
          ))}
      </tbody>
    </table>
  );
}
export function MatchupForm({
  lines,
  foe,
  names,
  value,
  onChange,
  picture,
}: {
  lines: Lines;
  foe: Lines | null;
  names: (id: string) => string;
  picture?: (id: string) => ReactNode;
  value: MatchRule[];
  onChange: (r: MatchRule[]) => void;
}) {
  const set = (unit: MatchRule["unit"], theirs: number, ours: string) =>
    onChange([
      ...value.filter((r) => r.unit !== unit || r.theirs !== theirs),
      ...(ours === "" ? [] : [{ unit, theirs, ours: +ours }]),
    ]);
  const label = (ids: string[]) => ids.map(names).join(", ");
  return (
    <table className="fx-table fx-spread">
      <thead>
        <tr>
          <th>When they send</th>
          <th>Send</th>
        </tr>
      </thead>
      <tbody>
        {(["forwards", "defence"] as const).flatMap((unit) =>
          lines[unit].map((_, theirs) => (
            <tr key={unit + theirs}>
              <td>
                {unit === "forwards" ? "Line" : "Pair"} {theirs + 1}
                {foe && picture && (
                  <span className="fx-faces">
                    {foe[unit][theirs].map((id) => (
                      <span key={id}>
                        {picture(id)}
                        {names(id)}
                      </span>
                    ))}
                  </span>
                )}
                {foe && !picture && <span className="fx-muted"> {label(foe[unit][theirs])}</span>}
              </td>
              <td>
                <select
                  aria-label={`Against ${unit === "forwards" ? "line" : "pair"} ${theirs + 1}`}
                  value={value.find((r) => r.unit === unit && r.theirs === theirs)?.ours ?? ""}
                  onChange={(e) => set(unit, theirs, e.target.value)}
                >
                  <option value="">No preference</option>
                  {lines[unit].map((ids, i) => (
                    <option key={i} value={i}>
                      {i + 1}. {label(ids)}
                    </option>
                  ))}
                </select>
              </td>
            </tr>
          )),
        )}
      </tbody>
    </table>
  );
}

const sections = ["Tactics", "Lines", "Players", "Ice time", "Matchups", "Bench"] as const;
function say(c: Command, names: (id: string) => string) {
  switch (c.type) {
    case "tactics":
      return Object.entries(c.tactics)
        .map(([k, v]) => `${tacticNames[k as keyof Tactics]}: ${v}`)
        .join(", ");
    case "lines":
      return "New lines";
    case "matching":
      return "Line matching";
    case "instruction":
      return `Instructions for ${names(c.playerId)}`;
    case "goalie":
      return `${names(c.playerId)} in goal`;
    case "empty-net":
      return c.pulled ? "Pull the goalie" : "Goalie back in";
    case "timeout":
      return "Timeout";
  }
}
/** The sheet as it is once the engine has the command. Net and timeout are not on it. */
function put(sheet: TeamSheet, c: Command): TeamSheet {
  switch (c.type) {
    case "tactics":
      return { ...sheet, tactics: { ...sheet.tactics, ...c.tactics } };
    case "lines":
      return { ...sheet, lines: structuredClone(c.lines) };
    case "matching":
      return { ...sheet, matching: c.rules };
    case "instruction":
      return {
        ...sheet,
        instructions: { ...sheet.instructions, [c.playerId]: c.instruction },
      };
    default:
      return sheet;
  }
}
/** Adds a change to those waiting. A second one for the same thing takes the place of the first. */
export function collect(list: Command[], c: Command): Command[] {
  const same = (x: Command) =>
    x.type === c.type &&
    (x.type !== "instruction" || (c.type === "instruction" && x.playerId === c.playerId));
  const old = list.find(same);
  const next =
    old?.type === "tactics" && c.type === "tactics"
      ? { ...c, tactics: { ...old.tactics, ...c.tactics } }
      : c;
  return old ? list.map((x) => (x === old ? next : x)) : [...list, next];
}
/** Every control sends a command to the engine. This panel never works out what the command does. */
export function Coach({
  match,
  side,
  state,
}: {
  match: MatchController;
  side: Side;
  state: GameState;
}) {
  const [tab, setTab] = useState<(typeof sections)[number]>("Tactics");
  const [sent, setSent] = useState<TeamSheet>(() =>
    structuredClone(match.setup.teams[sideIndex(side)]),
  );
  /** Changes that wait to go together */
  const [together, setTogether] = useState(false);
  const [waiting, setWaiting] = useState<Command[]>([]);
  const sheet = waiting.reduce(put, sent);
  const [draft, setDraft] = useState<Lines>(() => structuredClone(sent.lines));
  const [error, setError] = useState("");
  const i = sideIndex(side),
    foe = match.setup.teams[1 - i];
  const all = new Map(match.setup.teams.flatMap((t) => t.players.map((p) => [p.id, p] as const)));
  const names = (id: string) => all.get(id)?.name.split(" ").slice(1).join(" ") || "";
  const known = new Map(sheet.players.map((p) => [p.id, p]));
  const wrong = checkLines(draft, known);
  const edited = JSON.stringify(draft) !== JSON.stringify(sheet.lines);
  async function deliver(commands: Command[]) {
    setError("");
    try {
      const out = await match.sendAll(side, commands);
      const bad = out.find((r) => r.status === "rejected");
      if (bad) setError(bad.reason ?? "The engine rejected that.");
      setSent((s) => out.reduce((n, r) => (r.status === "accepted" ? put(n, r.command) : n), s));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  /** Goalie, net and timeout never wait for the others. */
  const send = (c: Command) =>
    together && put(sheet, c) !== sheet
      ? setWaiting((list) => collect(list, c))
      : void deliver([c]);
  const sendAll = () => {
    void deliver(waiting);
    setWaiting([]);
  };
  const undo = () => {
    setWaiting([]);
    setDraft(structuredClone(sent.lines));
  };
  const live = !match.finished;
  // While the game is paused its state is from before a change made at this moment.
  const now = match.receipts.filter(
    (r) => r.side === side && r.status === "accepted" && r.at >= state.t - 1e-6,
  );
  const net = now.map((r) => r.command).find((c) => c.type === "empty-net");
  const empty = net ? net.pulled : state.netEmpty[i];
  const timeouts = now.some((r) => r.command.type === "timeout") ? 0 : state.timeouts[i];
  const swap = now
    .filter((r) => r.applies === "immediately")
    .map((r) => r.command)
    .find((c) => c.type === "goalie");
  const goalie = swap ? swap.playerId : state.goalies[i];
  const recent = match.receipts.filter((r) => r.side === side).slice(0, 4);
  const took = (r: (typeof recent)[number]) => {
    const e = match.effect(r);
    if (e === "replaced") return "Replaced by a newer change";
    if (e)
      return `On the ice at ${periodName(e.period, match.setup.rules.playoff)} ${clock(e.clock)}`;
    return "Applies at the " + r.applies;
  };
  return (
    <div className="mx-coach">
      <Tabs label="Coaching" list={sections} value={tab} onChange={setTab} />
      {live && (
        <div className="mx-how">
          <label>
            <input
              type="checkbox"
              checked={together}
              onChange={(e) => {
                setTogether(e.target.checked);
                if (!e.target.checked && waiting.length) sendAll();
              }}
            />
            Send changes together
          </label>
          <label>
            <input
              type="checkbox"
              checked={match.whistles}
              onChange={(e) => match.setWhistles(e.target.checked)}
            />
            Pause at whistles
          </label>
          {waiting.length > 0 && (
            <div className="mx-send">
              <button className="primary" onClick={sendAll}>
                Send {waiting.length} {waiting.length === 1 ? "change" : "changes"}
              </button>
              <button onClick={undo}>Undo</button>
              <span>{waiting.map((c) => say(c, names)).join(". ")}</span>
            </div>
          )}
          {(match.behind || match.replay) && (
            <p role="status">
              You are looking back. A change applies at the furthest moment you have seen,{" "}
              {periodName(match.front.period, match.setup.rules.playoff)} {clock(match.front.clock)}
              .
            </p>
          )}
        </div>
      )}
      <fieldset disabled={!live}>
        <legend className="sr-only">Coaching controls</legend>
        {tab === "Tactics" && (
          <TacticsForm
            value={sheet.tactics}
            onChange={(t) => send({ type: "tactics", tactics: t })}
          />
        )}
        {tab === "Lines" && (
          <>
            <LineEditor
              lines={draft}
              players={sheet.players}
              energy={state.energy}
              onChange={setDraft}
            />
            <div className="mx-send">
              <button
                className="primary"
                disabled={!edited || wrong.length > 0}
                onClick={() => send({ type: "lines", lines: draft })}
              >
                {together ? "Add lines" : "Send lines"}
              </button>
              <button disabled={!edited} onClick={() => setDraft(structuredClone(sheet.lines))}>
                Undo
              </button>
              {wrong[0] && <span role="alert">{wrong[0]}</span>}
            </div>
          </>
        )}
        {(tab === "Players" || tab === "Ice time") && (
          <InstructionTable
            ice={tab === "Ice time"}
            players={sheet.players}
            value={sheet.instructions}
            onChange={(id, x) => send({ type: "instruction", playerId: id, instruction: x })}
          />
        )}
        {tab === "Matchups" && (
          <MatchupForm
            lines={sheet.lines}
            foe={foe.lines}
            names={names}
            value={sheet.matching}
            onChange={(rules) => send({ type: "matching", rules })}
          />
        )}
        {tab === "Bench" && (
          <div className="mx-bench">
            {sheet.players
              .filter((p) => p.position === "G")
              .map((p) => (
                <div key={p.id}>
                  <span>
                    <b>{p.name}</b>
                    <small>
                      {p.id === goalie ? (empty ? "On the bench, net empty" : "In goal") : "Backup"}
                    </small>
                  </span>
                  <button
                    disabled={p.id === goalie}
                    onClick={() => send({ type: "goalie", playerId: p.id })}
                  >
                    Put in goal
                  </button>
                </div>
              ))}
            <div>
              <span>
                <b>Empty net</b>
                <small>{empty ? "Extra skater on" : "Goalie in"}</small>
              </span>
              <button onClick={() => send({ type: "empty-net", pulled: !empty })}>
                {empty ? "Put the goalie back" : "Pull the goalie"}
              </button>
            </div>
            <div>
              <span>
                <b>Timeout</b>
                <small>{timeouts} left</small>
              </span>
              <button disabled={!timeouts} onClick={() => send({ type: "timeout" })}>
                Call timeout
              </button>
            </div>
          </div>
        )}
      </fieldset>
      <div className="mx-receipts" aria-live="polite">
        {error && <p role="alert">{error}</p>}
        {match.finished ? (
          <p>The game is over.</p>
        ) : (
          recent.map((r, k) => (
            <p key={r.at + "-" + k} data-status={r.status}>
              <span>
                {periodName(r.period, match.setup.rules.playoff)} {clock(r.clock)}
              </span>
              {say(r.command, names)}
              <small>
                {r.status === "rejected"
                  ? "Rejected"
                  : r.effect === "recorded"
                    ? `Received, not modelled by ${match.engine.name}`
                    : took(r)}
              </small>
            </p>
          ))
        )}
        {!recent.length && !error && !match.finished && (
          <p>A change counts from the moment you are watching.</p>
        )}
      </div>
    </div>
  );
}
