import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { MatchEvent, MatchSetup, Side } from "../engine/contract.mts";
import { clock, num, percent, savePct, share } from "../franchise/records.mts";
import { drawIce } from "../match/drawRink";
import { Empty, Pick, Tabs } from "../ui/parts";
import { unitRows } from "./derive.mts";
import {
  flowRows,
  outcomes,
  shotAttempts,
  shotTotals,
  type AnalyticsEngine,
  type ShotAttempt,
} from "./attempts.mts";
import "./reports.css";
import type { Tape } from "../match/playback.mts";

export type Data = {
  setup: MatchSetup;
  tape: Tape;
  events: MatchEvent[];
  until: number;
  engine?: AnalyticsEngine;
  onEvent?: (e: MatchEvent) => void;
};
const last = (name: string) => name.split(" ").slice(1).join(" ") || name;
const lookup = (s: MatchSetup) =>
  new Map(s.teams.flatMap((t) => t.players.map((p) => [p.id, p] as const)));
export const periodName = (p: number, playoff = false) =>
  p <= 3 ? "P" + p : playoff ? (p === 4 ? "OT" : p - 3 + "OT") : p === 4 ? "OT" : "SO";

function Plot({ children, label }: { children: ReactNode; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!,
      g = c.getContext("2d")!;
    g.setTransform(8, 0, 0, 8, 0, 0);
    g.clearRect(0, 0, 210, 95);
    g.translate(103, 45.5);
    drawIce(g, null, true);
  }, []);
  return (
    <div className="ax-plot">
      <canvas ref={ref} width={206 * 8} height={91 * 8} aria-hidden="true" />
      <svg viewBox="-103 -45.5 206 91" role="group" aria-label={label}>
        {children}
      </svg>
    </div>
  );
}
/** Club trims are light enough to read on black. Two similar trims fall back to white for the visitor. */
export function ink(setup: MatchSetup, i: number) {
  const rgb = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const [a, b] = setup.teams.map((t) => rgb(t.colors.trim));
  const near = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 90;
  return i && near ? "#ffffff" : setup.teams[i].colors.trim;
}

const sides = ["away", "home"] as const;
const all = "all";
const absent = "Unavailable";
const outcomeNames = {
  goal: "Goal",
  saved: "Saved",
  missed: "Missed",
  blocked: "Blocked",
  unknown: "Outcome unavailable",
};
const mark = {
  goal: <path d="M0 -2.9 2.9 0 0 2.9 -2.9 0Z" fill="currentColor" />,
  saved: <circle r="2.1" fill="currentColor" />,
  missed: <circle r="2.1" fill="none" />,
  blocked: <path d="M-2 -2 2 2M-2 2 2 -2" fill="none" />,
  unknown: <rect x="-1.8" y="-1.8" width="3.6" height="3.6" fill="none" />,
};

function ShotMap({ setup, events, onEvent, until, engine }: Data) {
  const [side, setSide] = useState<string>(all);
  const [period, setPeriod] = useState(all);
  const [strength, setStrength] = useState(all);
  const [outcome, setOutcome] = useState<string>(all);
  const [selected, setSelected] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const names = useMemo(() => lookup(setup), [setup]);
  const goalies = useMemo(
    () => new Set([...names.values()].filter((p) => p.position === "G").map((p) => p.id)),
    [names],
  );
  const attempts = useMemo(
    () => shotAttempts(events, until, setup.rules.playoff, goalies, engine),
    [events, until, setup.rules.playoff, goalies, engine],
  );
  const periods = [...new Set(["1", "2", "3", ...attempts.map((s) => String(s.event.period))])];
  if (period !== all && !periods.includes(period)) periods.push(period);
  const strengths = [...new Set(attempts.flatMap((s) => (s.strength ? [s.strength] : [])))].sort();
  if (strength !== all && strength !== absent && !strengths.includes(strength))
    strengths.push(strength);
  const shown = attempts.filter(
    (s) =>
      (side === all || side === s.event.side) &&
      (period === all || period === String(s.event.period)) &&
      (strength === all || strength === (s.strength ?? absent)) &&
      (outcome === all || outcome === s.outcome),
  );
  const active = shown.find((s) => s.event.id === (hover ?? selected));
  const plotted = shown.filter((s) => s.spot).length;
  const team = (s: ShotAttempt) =>
    s.event.side ? setup.teams[s.event.side === "home" ? 0 : 1].short : "Team unavailable";
  const displayName = (s: ShotAttempt) =>
    names.get(s.event.player ?? "")?.name ?? "Unknown shooter";
  const when = (s: ShotAttempt) =>
    periodName(s.event.period, setup.rules.playoff) + " " + clock(s.event.clock);
  const chance = (s: ShotAttempt) => (s.xg === null ? "xG unavailable" : s.xg.toFixed(2) + " xG");
  const select = (s: ShotAttempt) => {
    setSelected(s.event.id);
    onEvent?.(s.event);
  };
  return (
    <section className="ax ax-shots" aria-label="Shots and expected goals">
      <div className="ax-shot-filters" role="group" aria-label="Shot filters">
        <Pick
          label="Team"
          value={side}
          list={[all, ...sides]}
          names={{ all: "Both teams", home: setup.teams[0].short, away: setup.teams[1].short }}
          onChange={setSide}
        />
        <Pick
          label="Period"
          value={period}
          list={[all, ...periods]}
          names={{
            all: "All periods",
            ...Object.fromEntries(
              periods.map((p) => [p, periodName(Number(p), setup.rules.playoff)]),
            ),
          }}
          onChange={setPeriod}
        />
        <Pick
          label="On-ice strength"
          value={strength}
          list={[
            all,
            ...strengths,
            ...(strength === absent || attempts.some((s) => !s.strength) ? [absent] : []),
          ]}
          names={{ all: "All strengths", [absent]: "Skater count not recorded" }}
          onChange={setStrength}
        />
        <Pick
          label="Outcome"
          value={outcome}
          list={[all, ...outcomes]}
          names={{ all: "All outcomes", ...outcomeNames }}
          onChange={setOutcome}
        />
      </div>
      <p className="ax-shot-caption">
        Regulation and overtime. Skater counts are shown from the shooting team’s side.
      </p>
      <div className="ax-shot-teams">
        {sides
          .filter((s) => side === all || side === s)
          .map((s) => {
            const i = s === "home" ? 0 : 1;
            const totals = shotTotals(shown, s);
            return (
              <div className="ax-shot-team" key={s}>
                <h4>
                  <i style={{ background: ink(setup, i) }} />
                  {setup.teams[i].short}
                </h4>
                <dl>
                  <div>
                    <dt>Attempts</dt>
                    <dd>{totals.attempts}</dd>
                  </div>
                  <div>
                    <dt>On goal</dt>
                    <dd>{totals.unknownOutcome ? totals.onGoal + " known" : totals.onGoal}</dd>
                  </div>
                  <div>
                    <dt>Goals</dt>
                    <dd>{totals.unknownOutcome ? totals.goals + " known" : totals.goals}</dd>
                  </div>
                  <div>
                    <dt>Blocked</dt>
                    <dd>{totals.unknownOutcome ? totals.blocked + " known" : totals.blocked}</dd>
                  </div>
                  <div>
                    <dt>{totals.known && totals.known < totals.attempts ? "Known xG" : "xG"}</dt>
                    <dd>{totals.known ? totals.xg.toFixed(2) : "—"}</dd>
                  </div>
                </dl>
                {totals.attempts > 0 && totals.known < totals.attempts && (
                  <small>
                    {totals.known
                      ? "xG recorded for " + totals.known + " of " + totals.attempts + " attempts"
                      : "xG unavailable"}
                  </small>
                )}
              </div>
            );
          })}
      </div>
      <div className="ax-shot-detail">
        <div className="ax-shot-rink">
          <div className="ax-shot-direction">
            <span>← {setup.teams[1].short} attacks left</span>
            <span>{setup.teams[0].short} attacks right →</span>
          </div>
          <Plot label={plotted + " recorded shot locations"}>
            {shown.map(
              (s) =>
                s.spot && (
                  <g
                    key={s.event.id}
                    transform={"translate(" + s.spot.x + " " + s.spot.y + ")"}
                    className="ax-shot-mark"
                    data-active={active === s}
                    style={{ color: ink(setup, s.event.side === "home" ? 0 : 1) }}
                    onPointerEnter={() => setHover(s.event.id)}
                    onPointerLeave={() => setHover(null)}
                    onClick={() => select(s)}
                    aria-hidden="true"
                  >
                    <circle r="4.2" fill="transparent" stroke="none" />
                    <circle className="ax-shot-halo" r="3.8" fill="none" />
                    {mark[s.outcome]}
                    {s.danger === "High danger" && (
                      <circle className="ax-shot-danger" r="3.35" fill="none" />
                    )}
                  </g>
                ),
            )}
          </Plot>
          <ul className="ax-shot-legend" aria-label="Shot map legend">
            {outcomes
              .filter((o) => o !== "unknown" || shown.some((s) => s.outcome === o))
              .map((o) => (
                <li key={o}>
                  <svg viewBox="-4 -4 8 8" aria-hidden="true">
                    {mark[o]}
                  </svg>
                  {outcomeNames[o]}
                </li>
              ))}
            {shown.some((s) => s.danger !== null) && (
              <li>
                <svg viewBox="-4 -4 8 8" aria-hidden="true">
                  <circle r="3" fill="none" strokeDasharray="1.4 0.8" />
                </svg>
                High danger
              </li>
            )}
          </ul>
          <p className="ax-shot-caption">
            {shown.length - plotted > 0
              ? shown.length - plotted + " attempts have no recorded map location. "
              : ""}
            {active
              ? team(active) +
                " · " +
                displayName(active) +
                " · " +
                when(active) +
                " · " +
                chance(active)
              : "Points mark where shots were released."}
          </p>
          {shown.some((s) => s.danger !== null) && (
            <p className="ax-shot-caption">
              Danger uses the engine’s threshold for shots on goal with a goalie in net.
            </p>
          )}
        </div>
        <div className="ax-shot-feed">
          <h4>
            {shown.length} {shown.length === 1 ? "attempt" : "attempts"}
          </h4>
          {shown.length ? (
            <ul aria-label="Shot attempts" className="ax-shot-list">
              {[...shown].reverse().map((s) => (
                <li key={s.event.id}>
                  <button
                    type="button"
                    data-active={active === s}
                    aria-pressed={onEvent ? undefined : selected === s.event.id}
                    onFocus={() => setHover(s.event.id)}
                    onBlur={() => setHover(null)}
                    onPointerEnter={() => setHover(s.event.id)}
                    onPointerLeave={() => setHover(null)}
                    onClick={() => select(s)}
                  >
                    <span>
                      {when(s)} · {team(s)}
                    </span>
                    <strong>{displayName(s)}</strong>
                    <span>
                      {outcomeNames[s.outcome]} · {chance(s)}
                    </span>
                    <span>
                      {s.danger ?? "Danger unavailable"}
                      {s.strength ? " · " + s.strength : ""}
                      {!s.spot ? " · Location unavailable" : ""}
                    </span>
                    {onEvent && <span className="ax-shot-replay">Watch replay</span>}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>
              {attempts.length
                ? "No shot attempts for these filters."
                : "No shot attempts recorded yet."}
            </Empty>
          )}
        </div>
      </div>
    </section>
  );
}

function Flow({ setup, tape, until, engine }: Data) {
  const rows = flowRows(tape.state(until), until, engine);
  const missing = rows.filter((row) => row.home === null || row.away === null);
  const splitMissing = missing.some((r) => r.key === "entriesCarried" || r.key === "dumpIns");
  const otherMissing = missing.some((r) => r.key !== "entriesCarried" && r.key !== "dumpIns");
  const formatted = (value: number | null, seconds: boolean) =>
    value === null ? (
      <>
        <span aria-hidden="true">&mdash;</span>
        <span className="sr-only">Not recorded</span>
      </>
    ) : seconds ? (
      clock(value)
    ) : (
      String(value)
    );
  return (
    <section className="ax ax-flow">
      <header>
        <h3>Possession &amp; transitions</h3>
      </header>
      <p className="ax-shot-caption">Recorded totals through the current point in the game.</p>
      {rows.length ? (
        <table className="fx-table">
          <caption className="sr-only">Team possession and transition totals</caption>
          <thead>
            <tr>
              <th scope="col">Metric</th>
              <th scope="col">{setup.teams[1].short}</th>
              <th scope="col">{setup.teams[0].short}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row">{row.label}</th>
                <td>{formatted(row.away, row.seconds)}</td>
                <td>{formatted(row.home, row.seconds)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <Empty>No team totals have been recorded at this point in the game.</Empty>
      )}
      {splitMissing && (
        <p className="ax-shot-caption">
          {engine?.id === "blue-line-preview"
            ? "This preview counts failed entries too, so controlled entries and dump-ins cannot be separated."
            : "This recording lacks a reliable split between controlled entries and dump-ins. A dash means the count is unknown."}
        </p>
      )}
      {otherMissing && (
        <p className="ax-shot-caption">
          A dash means this recording has no usable team total for that statistic.
        </p>
      )}
      {rows.some(
        (row) => row.key === "entriesCarried" && row.home !== null && row.away !== null,
      ) && <p className="ax-shot-caption">Controlled entries include carry-ins and pass-ins.</p>}
    </section>
  );
}

export function UnitTable({ setup, tape, events, until }: Data) {
  const [side, setSide] = useState<Side>("home");
  const names = lookup(setup);
  const rows = useMemo(() => {
    const states = tape.states.filter((s) => s.t <= until);
    return [
      ...unitRows(states, events, setup, side, "forwards"),
      ...unitRows(states, events, setup, side, "defence"),
    ];
  }, [events, side, setup, tape]);
  return (
    <section className="ax">
      <header>
        <h3>Line performance</h3>
        <Pick
          label="Club"
          hide
          value={side}
          list={["away", "home"] as const}
          names={{ home: setup.teams[0].short, away: setup.teams[1].short }}
          onChange={setSide}
        />
        <span className="fx-muted">Five on five, by starting lines</span>
      </header>
      <table className="fx-table">
        <thead>
          <tr>
            <th>Unit</th>
            <th>TOI</th>
            <th title="Shot attempts for">CF</th>
            <th title="Shot attempts against">CA</th>
            <th title="Share of shot attempts">CF%</th>
            <th>xGF</th>
            <th>xGA</th>
            <th>GF</th>
            <th>GA</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td>{r.players.map((id) => last(names.get(id)?.name ?? "")).join(" · ")}</td>
              <td>{clock(r.toi)}</td>
              <td>{r.cf}</td>
              <td>{r.ca}</td>
              <td>{percent(share(r.cf, r.ca), 0)}</td>
              <td>{num(r.xgf, 2)}</td>
              <td>{num(r.xga, 2)}</td>
              <td>{r.gf}</td>
              <td>{r.ga}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
export function GoalieTable({ setup, tape, until }: Data) {
  const s = tape.state(until);
  if (!s) return null;
  const rows = setup.teams.flatMap((t) =>
    t.players
      .filter((p) => p.position === "G" && s.players[p.id].toi > 0)
      .map((p) => ({ p, t, s: s.players[p.id] })),
  );
  return (
    <section className="ax">
      <header>
        <h3>Goalies</h3>
      </header>
      <table className="fx-table">
        <thead>
          <tr>
            <th>Goalie</th>
            <th>TOI</th>
            <th>SA</th>
            <th>GA</th>
            <th>SV%</th>
            <th title="Expected goals against">xGA</th>
            <th title="Goals saved above expected">GSAx</th>
            <th title="High-danger shots against">HDSA</th>
            <th title="High-danger save percentage">HDSV%</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ p, t, s }) => (
            <tr key={p.id}>
              <td title={p.name}>
                <span className="sr-only">{p.name}</span>
                <span aria-hidden="true">{last(p.name)}</span>{" "}
                <span className="fx-muted">{t.short}</span>
              </td>
              <td>{clock(s.toi)}</td>
              <td>{s.sa}</td>
              <td>{s.ga}</td>
              <td>{percent(savePct(s))}</td>
              <td>{num(s.xga, 2)}</td>
              <td>{s.xga === null ? "—" : (s.xga - s.ga).toFixed(2)}</td>
              <td>{s.hdsa}</td>
              <td>{percent(savePct({ sa: s.hdsa, ga: s.hdga }))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
export const reports = ["Shots & xG", "Flow", "Lines"] as const;
export function Reports(d: Data) {
  const [tab, setTab] = useState<(typeof reports)[number]>("Shots & xG");
  const [columns, setColumns] = useState<"Standard" | "Advanced">("Standard");
  return (
    <div className="fx-fill ax-reports">
      <Tabs label="Game analytics" list={reports} value={tab} onChange={setTab} />
      {tab === "Shots & xG" && <ShotMap key={d.setup.matchId} {...d} />}
      {tab === "Flow" && <Flow {...d} />}
      {tab === "Lines" && (
        <div className="fx-fill ax-lines" data-columns={columns}>
          <Tabs
            label="Line and goalie statistics"
            list={["Standard", "Advanced"] as const}
            value={columns}
            onChange={setColumns}
          />
          <UnitTable {...d} />
          <GoalieTable {...d} />
        </div>
      )}
    </div>
  );
}
