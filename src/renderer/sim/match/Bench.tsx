import { useEffect, useRef, useState } from "react";
import {
  sideIndex,
  unitLabel,
  unitLabels,
  type UnitKey,
  type TeamSheet,
  type Command,
  type GameState,
  type Receipt,
  type Side,
} from "../engine/contract.mts";
import { ink, periodName } from "../analytics/charts";
import { clock } from "../franchise/records.mts";
import { Pick } from "../ui/parts";
import {
  CHANCE,
  changesOf,
  energyOf,
  matchup,
  netNow,
  quickChanges,
  restLine,
  say,
  sheetNow,
  stretch,
  tips,
  type Quick,
  type Stretch,
} from "./orders.mts";
import type { MatchController } from "./controller.mts";
import { Tape } from "./playback.mts";

/** The club's sheet as it is now, and the way to change it. Every panel shows the same one. */
export function useBench(match: MatchController, side: Side, state: GameState) {
  const [error, setError] = useState("");
  async function deliver(commands: Command[]) {
    setError("");
    try {
      const out = await match.sendAll(side, commands);
      const bad = out.find((r) => r.status === "rejected");
      if (bad) setError(bad.reason ?? "The engine rejected that.");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  return {
    sheet: sheetNow(match.setup, side, match.receipts),
    net: netNow(match.receipts, side, state),
    error,
    deliver,
  };
}
export function tookEffect(match: MatchController, r: Receipt) {
  if (r.status === "rejected") return "Rejected";
  if (r.command.type === "next-unit" && !r.command.request) return "Cancelled";
  if (r.effect === "recorded") return `Received, not modelled by ${match.engine.name}`;
  const e = match.effect(r);
  if (e === "replaced") return "Replaced by a newer change";
  if (e)
    return `On the ice at ${periodName(e.period, match.setup.rules.playoff)} ${clock(e.clock)}`;
  if (r.command.type === "next-unit")
    return match.finished ? "Did not deploy" : "Queued for next legal change";
  return "Applies at the " + r.applies;
}

/** One order at a time. Current bench receipts survive a tab switch or rewind. */
export function NextChange({
  match,
  side,
  sheet,
  deliver,
}: {
  match: MatchController;
  side: Side;
  sheet: TeamSheet;
  deliver: (commands: Command[]) => Promise<void>;
}) {
  if (match.recorded || !match.engine.models.includes("next-unit") || match.finished) return null;
  const last = match.receipts.find(
    (r) => r.side === side && r.status === "accepted" && r.command.type === "next-unit",
  );
  const pending =
    last && last.command.type === "next-unit" && !match.effect(last) ? last.command.request : null;
  const off = !!match.advanceTarget || match.tape.state(match.seen)?.strength === "Shootout";
  return (
    <div className="mx-send" role="group" aria-label="Next change">
      <label style={{ minWidth: 0, width: "100%" }}>
        Next change{" "}
        <select
          disabled={off}
          aria-label="Queue next unit"
          style={{ width: "100%" }}
          value={pending ? pending.unit + "-" + pending.index : ""}
          onChange={(e) => {
            const [unit, k] = e.target.value.split("-");
            void deliver([
              {
                type: "next-unit",
                request: unit ? { unit: unit as UnitKey, index: Number(k) } : null,
              },
            ]);
          }}
        >
          <option value="">Automatic rotation</option>
          {(Object.keys(unitLabels) as UnitKey[]).flatMap(
            (unit) =>
              sheet.lines[unit]?.map((ids, index) => (
                <option key={unit + "-" + index} value={unit + "-" + index}>
                  {unitLabel({ unit, index })} -{" "}
                  {ids
                    .map((id) =>
                      sheet.players
                        .find((p) => p.id === id)
                        ?.name.split(" ")
                        .at(-1),
                    )
                    .join(", ")}
                </option>
              )) ?? [],
          )}
        </select>
      </label>
      {pending && (
        <>
          <span role="status">
            {unitLabel(pending)} queued for the next legal change at that strength.
          </span>
          <button
            disabled={off}
            onClick={() => void deliver([{ type: "next-unit", request: null }])}
          >
            Cancel queue
          </button>
        </>
      )}
    </div>
  );
}
/** Quick changes, what the numbers show, and the game before and since a change */
export function Bench({
  match,
  side,
  state,
  chosen,
  onChoose,
}: {
  match: MatchController;
  side: Side;
  state: GameState;
  /** Engine time of the change to look at. Null is the newest. */
  chosen: number | null;
  onChoose: (at: number | null) => void;
}) {
  const { sheet, net, error, deliver } = useBench(match, side, state);
  const [theirs, setTheirs] = useState("0");
  const numbers = useRef<HTMLElement>(null);
  // Picked on the timeline: its numbers may be further down the panel.
  useEffect(() => {
    if (chosen !== null) numbers.current?.scrollIntoView({ block: "nearest" });
  }, [chosen]);
  const { setup } = match;
  const i = sideIndex(side),
    foe = setup.teams[1 - i];
  const live = !match.finished,
    back = match.behind || !!match.replay;
  const events = match.events();
  const quick = quickChanges(setup, side, sheet, net);
  const { frames } = match.tape;
  const list =
    live && !back
      ? tips({
          setup,
          side,
          sheet,
          state,
          events,
          quick,
          onIce: (t) => frames[Math.max(0, Tape.at(frames, t))]?.onIce ?? [],
        }).slice(0, 2)
      : [];
  const last = (id: string) => {
    const name = foe.players.find((p) => p.id === id)?.name ?? "";
    return name.split(" ").slice(1).join(" ") || name;
  };
  const press = (q: Quick) => void deliver(q.commands);
  const rule = sheet.matching.find((r) => r.unit === "forwards" && r.theirs === +theirs);
  // A change made later than the moment on screen has no numbers yet.
  const changes = changesOf(match.receipts, side).filter((c) => c.at <= match.time + 0.15);
  const at = changes.find((c) => c.at === chosen) ?? changes[0];
  const told = (c: (typeof changes)[number]) =>
    say(
      c.receipts.map((r) => r.command),
      setup,
    );
  const when = (c: (typeof changes)[number]) =>
    `${periodName(c.period, setup.rules.playoff)} ${clock(c.clock)}`;
  return (
    <div className="mx-now">
      {live && (
        <section aria-label="What the numbers show">
          <h3>What the numbers show</h3>
          {list.map((t) => (
            <div className="mx-tip" key={t.id}>
              <p>{t.text}</p>
              <button onClick={() => press(t.change)} title={t.change.detail}>
                {t.change.title}
              </button>
            </div>
          ))}
          {!list.length && (
            <p className="fx-muted">
              {back
                ? "You are looking back. A change applies where you left off."
                : "Nothing stands out yet."}
            </p>
          )}
        </section>
      )}
      {error && (
        <p className="mx-error" role="alert">
          {error}
        </p>
      )}
      {live && (
        <section aria-label="Quick changes">
          <h3>Quick changes</h3>
          <NextChange match={match} side={side} sheet={sheet} deliver={deliver} />
          <div className="mx-quick">
            {quick.map((q) => (
              <button
                key={q.id}
                aria-pressed={q.id === "goalie" ? undefined : q.on}
                disabled={q.fixed}
                title={
                  q.fixed
                    ? "This is your plan already"
                    : q.on
                      ? "Press again for your plan"
                      : undefined
                }
                onClick={() => press(q)}
              >
                <b>{q.title}</b>
                <small>{q.detail}</small>
              </button>
            ))}
          </div>
          <div className="mx-rest" role="group" aria-label="Rest a line">
            <span>
              <b>Rest a line</b>
              <small>Even-strength time: Less</small>
            </span>
            {sheet.lines.forwards.map((ids, k) => {
              const q = restLine(setup.teams[i], sheet, k),
                energy = energyOf(state, ids);
              return (
                <button
                  key={k}
                  aria-label={q.title}
                  aria-pressed={q.on}
                  disabled={q.fixed}
                  title={energy === null ? undefined : `Energy ${Math.round(energy)}`}
                  onClick={() => press(q)}
                >
                  <b>{k + 1}</b>
                  {energy !== null && <small>{Math.round(energy)}</small>}
                </button>
              );
            })}
          </div>
          <div className="mx-match">
            <Pick
              label="Their line"
              value={theirs}
              list={foe.lines.forwards.map((_, k) => String(k))}
              names={Object.fromEntries(
                foe.lines.forwards.map((ids, k) => [k, `${k + 1}, ${last(ids[1])}`]),
              )}
              onChange={setTheirs}
            />
            <Pick
              label="Send"
              value={rule ? String(rule.ours) : ""}
              list={["", ...sheet.lines.forwards.map((_, k) => String(k))]}
              names={Object.fromEntries([
                ["", "Any line"],
                ...sheet.lines.forwards.map((_, k) => [k, `Line ${k + 1}`]),
              ])}
              onChange={(v) => press(matchup(sheet, +theirs, v === "" ? null : +v))}
            />
          </div>
        </section>
      )}
      <section aria-label="Before and since a change" ref={numbers}>
        <h3>Before and since a change</h3>
        {!at ? (
          <p className="fx-muted">Make a change and the numbers around it show here.</p>
        ) : (
          <>
            {changes.length > 1 ? (
              <Pick
                label="Change"
                hide
                value={String(at.at)}
                list={changes.map((c) => String(c.at))}
                names={Object.fromEntries(changes.map((c) => [c.at, `${when(c)} ${told(c)}`]))}
                onChange={(v) => onChoose(+v)}
              />
            ) : (
              <p>
                <b>{when(at)}</b> {told(at)}
              </p>
            )}
            <p className="fx-muted">{tookEffect(match, at.receipts[0])}</p>
            <Compare match={match} at={at.at} state={state} />
          </>
        )}
      </section>
    </div>
  );
}
/** Away on the left and home on the right, like the score */
function Compare({ match, at, state }: { match: MatchController; at: number; state: GameState }) {
  const { setup, tape } = match,
    events = match.events();
  const then = tape.state(at)!;
  const before = stretch(setup, events, null, then),
    since = stretch(setup, events, then, state);
  const rows: [string, (s: Stretch) => [number, number] | null, (v: number) => string][] = [
    ["Shots on goal", (s) => s.shots, String],
    ["Chances", (s) => s.chances, String],
    ["Expected goals", (s) => s.xg, (v) => v.toFixed(1)],
    ["Attacking zone", (s) => s.zone, clock],
    ["Faceoffs won", (s) => s.faceoffs, String],
  ];
  return (
    <>
      <table className="fx-table mx-compare">
        <thead>
          <tr>
            <th />
            <th colSpan={2}>Before, {clock(before.seconds)}</th>
            <th colSpan={2}>Since, {clock(since.seconds)}</th>
          </tr>
          <tr>
            <th />
            {[0, 1].flatMap((k) =>
              ([1, 0] as const).map((s) => (
                <th key={k + "-" + s} style={{ color: ink(setup, s) }}>
                  {setup.teams[s].short}
                </th>
              )),
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, get, show]) => (
            <tr key={label}>
              <td>{label}</td>
              {[before, since].flatMap((s, k) =>
                [1, 0].map((club) => {
                  const v = get(s);
                  return <td key={k + "-" + club}>{v ? show(v[club]) : "—"}</td>;
                }),
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="ax-note">
        {since.seconds < 1200 ? "A few minutes is a small sample. " : ""}
        Other things changed too, so this does not say what your change did. A chance is a shot
        expected to go in at least one time in {Math.round(1 / CHANCE)}.
      </p>
    </>
  );
}
