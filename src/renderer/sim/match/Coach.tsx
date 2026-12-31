import { rememberPlayback } from "./preferences.mts";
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
} from "../engine/contract.mts";
import { clock } from "../franchise/records.mts";
import { Pick, Tabs } from "../ui/parts";
import { periodName } from "../analytics/charts";
import { collect, put, say, tacticNames } from "./orders.mts";
import { useFace } from "./EventCard";
import { NextChange, tookEffect, useBench } from "./Bench";
import type { MatchController } from "./controller.mts";
import { LineEditor } from "../ui/LineEditor";

export function TacticsForm({
  value,
  onChange,
}: {
  value: Tactics;
  onChange: (t: Partial<Tactics>) => void;
}) {
  return (
    <div className="mx-tactics" role="group" aria-label="Team systems">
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
                      <option key={v} value={v} aria-label={v} title={v}>
                        {v === "Team default" ? "—" : v}
                      </option>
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

const sections = ["Systems", "Lines", "Players", "Ice time", "Matchups", "Goalie"] as const;
export type CoachSection = (typeof sections)[number];
/** Every control sends a command to the engine. This panel never works out what the command does. */
export function Coach({
  match,
  side,
  state,
  tab,
  onTab,
  onReturn,
}: {
  match: MatchController;
  side: Side;
  state: GameState;
  tab: CoachSection;
  onTab: (tab: CoachSection) => void;
  onReturn?: () => void;
}) {
  const face = useFace(match.setup);
  const { sheet: sent, net, error, deliver } = useBench(match, side, state);
  /** Changes that wait to go together */
  const [together, setTogether] = useState(false);
  const [waiting, setWaiting] = useState<Command[]>([]);
  const sheet = waiting.reduce(put, sent);
  const [draft, setDraft] = useState<Lines>(() => structuredClone(sent.lines));
  const i = sideIndex(side),
    foe = match.setup.teams[1 - i];
  const all = new Map(match.setup.teams.flatMap((t) => t.players.map((p) => [p.id, p] as const)));
  const names = (id: string) =>
    all.get(id)?.name.split(" ").slice(1).join(" ") || all.get(id)?.name || "";
  const known = new Map(sheet.players.map((p) => [p.id, p]));
  const wrong = checkLines(draft, known);
  const edited = JSON.stringify(draft) !== JSON.stringify(sheet.lines);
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
  const { empty, goalie, timeouts } = net;
  const recent = match.receipts.filter((r) => r.side === side).slice(0, 4);
  return (
    <div className="mx-coach">
      <Tabs label="Coaching" list={sections} value={tab} onChange={onTab} />
      {onReturn && (
        <button className="mx-coach-return" onClick={onReturn}>
          {match.intermission ? "Return to intermission" : "Return to puck drop"}
        </button>
      )}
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
              onChange={(e) => {
                match.setWhistles(e.target.checked);
                rememberPlayback({ whistles: e.target.checked });
              }}
            />
            Pause at whistles
          </label>
          {waiting.length > 0 && (
            <div className="mx-send">
              <button className="primary" onClick={sendAll}>
                Send {waiting.length} {waiting.length === 1 ? "change" : "changes"}
              </button>
              <button onClick={undo}>Undo</button>
              <span>{say(waiting, match.setup)}</span>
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
      <fieldset disabled={!live || !!match.advanceTarget}>
        <legend className="sr-only">Coaching controls</legend>
        {tab === "Systems" && (
          <TacticsForm
            value={sheet.tactics}
            onChange={(t) => send({ type: "tactics", tactics: t })}
          />
        )}
        {tab === "Lines" && (
          <>
            {!edited && !waiting.length && (
              <NextChange match={match} side={side} sheet={sent} deliver={deliver} />
            )}
            <LineEditor
              picture={(id) => (known.has(id) ? face(known.get(id)!, 64) : null)}
              systems={{
                tactics: sheet.tactics,
                following: false,
                change: (t) => send({ type: "tactics", tactics: t }),
              }}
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
        {tab === "Goalie" && (
          <div className="mx-bench">
            {sheet.players
              .filter((p) => p.position === "G")
              .map((p) => (
                <div key={p.id}>
                  <span>
                    <b title={p.name}>{names(p.id) || p.name}</b>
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
              {say([r.command], match.setup)}
              <small>{tookEffect(match, r)}</small>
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
