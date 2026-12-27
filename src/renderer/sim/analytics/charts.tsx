import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { MatchEvent, MatchSetup, Side } from "../engine/contract.mts";
import { clock, num, percent, savePct, share } from "../franchise/records.mts";
import { drawIce } from "../match/drawRink";
import { Empty, Pick, Tabs } from "../ui/parts";
import {
  elapsed,
  heat,
  passLinks,
  pressure,
  shotSpots,
  unitRows,
  xgSteps,
  type Spot,
} from "./derive.mts";
import type { Tape } from "../match/playback.mts";

export type Data = {
  setup: MatchSetup;
  tape: Tape;
  events: MatchEvent[];
  until: number;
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
const Key = ({ setup }: { setup: MatchSetup }) => (
  <div className="ax-key">
    {[1, 0].map((i) => (
      <span key={i}>
        <i style={{ background: ink(setup, i) }} />
        {setup.teams[i].short} {i ? "attack left" : "attack right"}
      </span>
    ))}
  </div>
);
/** Club trims are light enough to read on black. Two similar trims fall back to white for the visitor. */
export function ink(setup: MatchSetup, i: number) {
  const rgb = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const [a, b] = setup.teams.map((t) => rgb(t.colors.trim));
  const near = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 90;
  return i && near ? "#ffffff" : setup.teams[i].colors.trim;
}

export function ShotMap({ setup, events, onEvent }: Data) {
  const [side, setSide] = useState<"Both" | Side>("Both");
  const [kind, setKind] = useState<"All attempts" | "On goal" | "Goals">("All attempts");
  const [hot, setHot] = useState<Spot | null>(null);
  const names = useMemo(() => lookup(setup), [setup]);
  const spots = useMemo(() => shotSpots(events), [events]);
  const shown = spots.filter(
    (s) =>
      (side === "Both" || s.side === side) &&
      (kind === "All attempts" ||
        s.e.outcome === "goal" ||
        (kind === "On goal" && s.e.outcome === "saved")),
  );
  const text = (s: Spot) =>
    `${setup.teams[s.side === "home" ? 0 : 1].short} · ${names.get(s.e.player!)?.name} · ${s.e.shotType ?? "Shot"} · ${s.e.outcome}${s.e.xg != null ? ` · ${s.e.xg.toFixed(2)} xG` : ""} · ${periodName(s.e.period, setup.rules.playoff)} ${clock(s.e.clock)}`;
  return (
    <section className="ax">
      <header>
        <h3>Shot map</h3>
        <Pick
          label="Club"
          hide
          value={side}
          list={["Both", "away", "home"] as const}
          names={{ Both: "Both clubs", home: setup.teams[0].short, away: setup.teams[1].short }}
          onChange={setSide}
        />
        <Pick
          label="Shots"
          hide
          value={kind}
          list={["All attempts", "On goal", "Goals"] as const}
          onChange={setKind}
        />
        <Key setup={setup} />
      </header>
      <Plot label={`${shown.length} shots`}>
        {shown.map((s) => {
          const color = ink(setup, s.side === "home" ? 0 : 1),
            goal = s.e.outcome === "goal";
          const r = s.e.xg != null ? 1 + Math.sqrt(s.e.xg) * 3.4 : 1.6;
          return (
            <circle
              key={s.e.id}
              cx={s.x}
              cy={s.y}
              r={r}
              fill={goal ? color : s.e.outcome === "saved" ? color + "55" : "transparent"}
              stroke={goal ? "#fff" : color}
              strokeWidth={goal ? 0.7 : 0.4}
              strokeDasharray={s.e.outcome === "blocked" ? "0.9 0.7" : undefined}
              role={onEvent ? "button" : undefined}
              tabIndex={onEvent ? 0 : undefined}
              aria-label={text(s) + (onEvent ? ". Watch replay" : "")}
              onMouseEnter={() => setHot(s)}
              onFocus={() => setHot(s)}
              onMouseLeave={() => setHot(null)}
              onBlur={() => setHot(null)}
              onClick={() => onEvent?.(s.e)}
              onKeyDown={(k) => k.key === "Enter" && onEvent?.(s.e)}
            />
          );
        })}
      </Plot>
      <p className="ax-note">
        {hot
          ? text(hot)
          : `Filled: goal. Tinted: saved. Outline: missed. Dashed: blocked.${spots.some((s) => s.e.xg != null) ? " Size: expected goals." : ""}${onEvent ? " Select a shot to replay it." : ""}`}
      </p>
    </section>
  );
}
export function Heatmap({ setup, tape, until }: Data) {
  const [who, setWho] = useState("puck");
  const grid = useMemo(() => {
    const p = lookup(setup).get(who);
    const side: Side = setup.teams[0].players.some((x) => x.id === who) ? "home" : "away";
    return heat(
      tape.frames,
      setup,
      who === "puck" ? "puck" : p ? { side, player: who } : { side: who as Side },
      until,
    );
    // Every half minute is often enough while a game is running.
  }, [setup, tape, who, Math.floor(until / 30)]);
  return (
    <section className="ax">
      <header>
        <h3>Heatmap</h3>
        <label className="fx-pick">
          <span className="sr-only">Show</span>
          <select value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="puck">Puck</option>
            {[1, 0].map((i) => (
              <optgroup key={i} label={setup.teams[i].name}>
                <option value={i ? "away" : "home"}>All {setup.teams[i].short} skaters</option>
                {setup.teams[i].players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.number} {p.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <Key setup={setup} />
      </header>
      <Plot label="Time spent in each area of the ice">
        <clipPath id="ax-ice">
          <rect x="-100" y="-42.5" width="200" height="85" rx="28" />
        </clipPath>
        <g clipPath="url(#ax-ice)">
          {grid.cells.map((v, i) => (
            <rect
              key={i}
              x={-100 + (i % grid.cols) * 5}
              y={-42.5 + Math.floor(i / grid.cols) * 5}
              width="5.05"
              height="5.05"
              fill="#ff9d3c"
              opacity={Math.min(0.88, (v / grid.max) * 0.88)}
            />
          ))}
        </g>
      </Plot>
      <p className="ax-note">
        {grid.total
          ? "Brighter areas were occupied longer while the clock ran."
          : "No tracking for this selection yet."}
      </p>
    </section>
  );
}
export function PassNetwork({ setup, events }: Data) {
  const [side, setSide] = useState<Side>("home");
  const team = setup.teams[side === "home" ? 0 : 1];
  const links = useMemo(() => passLinks(events, side), [events, side]);
  const [hot, setHot] = useState("");
  const totals = new Map<string, number>();
  links.forEach((l) => {
    totals.set(l.from, (totals.get(l.from) ?? 0) + l.made);
    totals.set(l.to, (totals.get(l.to) ?? 0) + l.made);
  });
  // Lines across, wings and pairs down, so units stay together.
  const at = new Map<string, [number, number]>();
  team.lines.forwards.forEach((u, i) =>
    u.forEach((id, k) => at.set(id, [24 + i * 48, 14 + k * 15])),
  );
  team.lines.defence.forEach((u, i) =>
    u.forEach((id, k) => at.set(id, [40 + i * 58, 64 + k * 15])),
  );
  const names = lookup(setup);
  const top = links[0]?.made || 1;
  const color = ink(setup, side === "home" ? 0 : 1);
  return (
    <section className="ax">
      <header>
        <h3>Passing network</h3>
        <Pick
          label="Club"
          hide
          value={side}
          list={["away", "home"] as const}
          names={{ home: setup.teams[0].short, away: setup.teams[1].short }}
          onChange={setSide}
        />
      </header>
      {links.length ? (
        <div className="ax-split">
          <svg
            viewBox="0 0 192 88"
            className="ax-net"
            role="group"
            aria-label={`Completed passes between ${team.name} skaters`}
          >
            {links
              .filter(
                (l) =>
                  l.made &&
                  at.has(l.from) &&
                  at.has(l.to) &&
                  (hot ? l.from === hot || l.to === hot : l.made > top * 0.16),
              )
              .map((l) => {
                const [x, y] = at.get(l.from)!,
                  [X, Y] = at.get(l.to)!;
                const bend = 0.14;
                return (
                  <path
                    key={l.from + l.to}
                    d={`M${x} ${y}Q${(x + X) / 2 + (Y - y) * bend} ${(y + Y) / 2 - (X - x) * bend} ${X} ${Y}`}
                    fill="none"
                    stroke={color}
                    strokeWidth={0.3 + (l.made / top) * 2.2}
                    opacity={0.25 + (l.made / top) * 0.6}
                  />
                );
              })}
            {[...at].map(([id, [x, y]]) => (
              <g
                key={id}
                tabIndex={0}
                role="img"
                aria-label={`${names.get(id)?.name}, ${totals.get(id) ?? 0} passes made and received`}
                onMouseEnter={() => setHot(id)}
                onMouseLeave={() => setHot("")}
                onFocus={() => setHot(id)}
                onBlur={() => setHot("")}
              >
                <circle
                  cx={x}
                  cy={y}
                  r="4.6"
                  fill={team.colors.field}
                  stroke={color}
                  strokeWidth=".8"
                />
                <text
                  x={x}
                  y={y + 1.5}
                  textAnchor="middle"
                  fontSize="4.4"
                  fontWeight="800"
                  fill="#fff"
                >
                  {names.get(id)?.number}
                </text>
                <text x={x} y={y + 8.4} textAnchor="middle" fontSize="3.1" fill="#c9c9cf">
                  {last(names.get(id)?.name ?? "")}
                </text>
              </g>
            ))}
          </svg>
          <table className="fx-table">
            <thead>
              <tr>
                <th>From</th>
                <th>To</th>
                <th>Made</th>
                <th>%</th>
              </tr>
            </thead>
            <tbody>
              {links
                .filter((l) => !hot || l.from === hot || l.to === hot)
                .slice(0, 9)
                .map((l) => (
                  <tr key={l.from + l.to}>
                    <td>{last(names.get(l.from)!.name)}</td>
                    <td>{last(names.get(l.to)!.name)}</td>
                    <td>{l.made}</td>
                    <td>{percent(l.made / l.tried, 0)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No passes yet.</Empty>
      )}
    </section>
  );
}
function TimeAxis({ end, w, h }: { end: number; w: number; h: number }) {
  return (
    <>
      {[1200, 2400, 3600]
        .filter((s) => s < end)
        .map((s) => (
          <line
            key={s}
            x1={(s / end) * w}
            x2={(s / end) * w}
            y1={0}
            y2={h}
            stroke="#ffffff30"
            strokeDasharray="3 3"
          />
        ))}
      {[0, 1, 2, 3]
        .filter((p) => p * 1200 < end)
        .map((p) => (
          <text key={p} x={(p * 1200 * w) / end + 5} y={h - 5} fontSize="11" fill="#96969c">
            {p === 3 ? "OT" : "P" + (p + 1)}
          </text>
        ))}
    </>
  );
}
export function Flow(d: Data) {
  const { setup, events, onEvent } = d;
  const state = d.tape.state(d.until);
  const overtime = setup.rules.playoff ? 1200 : 300;
  const now =
    state && state.period <= (setup.rules.playoff ? 99 : 4) ? elapsed(state, overtime) : 3900;
  const end = Math.max(3600, now);
  const xg = useMemo(() => xgSteps(events), [events]);
  const blocks = useMemo(() => pressure(events, end), [events, end]);
  const most = Math.max(4, ...blocks.map((b) => Math.max(b.home, b.away)));
  const w = 600,
    h = 170;
  const top = Math.max(2, ...(xg?.slice(-1).map((s) => Math.max(s.home, s.away)) ?? [])) * 1.12;
  const path = (side: Side) => {
    let out = "M0 " + h;
    for (const s of xg!)
      out += `H${((s.at / end) * w).toFixed(1)}V${(h - (s[side] / top) * h).toFixed(1)}`;
    return out + `H${(now / end) * w}`;
  };
  const goals = events.filter((e) => e.type === "goal");
  return (
    <>
      <section className="ax">
        <header>
          <h3>Expected goals</h3>
          <Totals
            setup={setup}
            home={xg ? num(xg.at(-1)!.home, 2) : "—"}
            away={xg ? num(xg.at(-1)!.away, 2) : "—"}
          />
        </header>
        {xg ? (
          <svg
            viewBox={`0 0 ${w} ${h}`}
            className="ax-chart"
            role="group"
            aria-label="Running expected goals"
          >
            {Array.from({ length: Math.floor(top) }, (_, i) => (
              <g key={i}>
                <line
                  x1="0"
                  x2={w}
                  y1={h - ((i + 1) / top) * h}
                  y2={h - ((i + 1) / top) * h}
                  stroke="#ffffff18"
                />
                <text
                  x={w - 4}
                  y={h - ((i + 1) / top) * h - 3}
                  fontSize="11"
                  textAnchor="end"
                  fill="#96969c"
                >
                  {i + 1}
                </text>
              </g>
            ))}
            <TimeAxis end={end} w={w} h={h} />
            {(["home", "away"] as const).map((s, i) => (
              <path key={s} d={path(s)} fill="none" stroke={ink(setup, i)} strokeWidth="2.4" />
            ))}
            {goals.map((e) => {
              const i = e.side === "home" ? 0 : 1,
                at = xg.find((s) => s.at === elapsed(e, overtime));
              return at ? (
                <circle
                  key={e.id}
                  cx={(at.at / end) * w}
                  cy={h - (at[e.side!] / top) * h}
                  r="5.5"
                  fill={ink(setup, i)}
                  stroke="#000"
                  strokeWidth="2"
                  tabIndex={onEvent ? 0 : undefined}
                  role={onEvent ? "button" : "img"}
                  aria-label={`${e.text}${onEvent ? " Watch replay" : ""}`}
                  onClick={() => onEvent?.(e)}
                  onKeyDown={(k) => k.key === "Enter" && onEvent?.(e)}
                />
              ) : null;
            })}
          </svg>
        ) : (
          <Empty>This engine does not send expected goals.</Empty>
        )}
      </section>
      <section className="ax">
        <header>
          <h3>Momentum</h3>
          <span className="fx-muted">Shot attempts every two minutes</span>
          <Totals
            setup={setup}
            home={String(blocks.reduce((n, b) => n + b.home, 0))}
            away={String(blocks.reduce((n, b) => n + b.away, 0))}
          />
        </header>
        <svg
          viewBox={`0 0 ${w} 130`}
          className="ax-chart"
          role="img"
          aria-label="Shot attempts by each club in two-minute blocks"
        >
          <TimeAxis end={end} w={w} h={130} />
          {blocks.map((b) => (
            <g key={b.at}>
              <rect
                x={(b.at / end) * w + 1}
                width={(120 / end) * w - 2}
                y={62 - (b.home / most) * 58}
                height={(b.home / most) * 58}
                fill={ink(setup, 0)}
              />
              <rect
                x={(b.at / end) * w + 1}
                width={(120 / end) * w - 2}
                y={64}
                height={(b.away / most) * 58}
                fill={ink(setup, 1)}
              />
            </g>
          ))}
          <line x1="0" x2={w} y1="63" y2="63" stroke="#ffffff55" />
        </svg>
      </section>
    </>
  );
}
const Totals = ({ setup, home, away }: { setup: MatchSetup; home: string; away: string }) => (
  <div className="ax-key">
    {[1, 0].map((i) => (
      <span key={i}>
        <i style={{ background: ink(setup, i) }} />
        {setup.teams[i].short} <b>{i ? away : home}</b>
      </span>
    ))}
  </div>
);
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
              <td>
                {p.name} <span className="fx-muted">{t.short}</span>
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
export const reports = ["Shots", "Flow", "Heatmap", "Passing", "Lines"] as const;
export function Reports(d: Data) {
  const [tab, setTab] = useState<(typeof reports)[number]>("Shots");
  return (
    <div className="fx-fill ax-reports">
      <Tabs label="Game analytics" list={reports} value={tab} onChange={setTab} />
      {tab === "Shots" && <ShotMap {...d} />}
      {tab === "Flow" && <Flow {...d} />}
      {tab === "Heatmap" && <Heatmap {...d} />}
      {tab === "Passing" && <PassNetwork {...d} />}
      {tab === "Lines" && (
        <div className="fx-fill ax-lines">
          <UnitTable {...d} />
          <GoalieTable {...d} />
        </div>
      )}
    </div>
  );
}
