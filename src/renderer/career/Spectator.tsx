import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Pause, Play, SkipForward, RotateCcw } from "lucide-react";
import type { Career, Fixture, Match } from "./standalone.mts";
import { timeline, sample, advance, type Mode } from "./playback.mts";
import { Rink } from "./Rink";
const clock = (n: number) => Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
const period = (n: number) => ["", "P1", "P2", "P3", "OT", "SO"][n];
export function Spectator({
  career,
  fixture,
  match,
  onBack,
  onRecord,
}: {
  career: Career;
  fixture: Fixture;
  match: Match;
  onBack: () => void;
  onRecord?: () => void;
}) {
  const t = useMemo(() => timeline(career, fixture, match), [career, fixture, match]);
  const teams = useMemo(
    () => [fixture.home, fixture.away].map((id) => career.clubs.find((c) => c.id === id)!),
    [career, fixture],
  );
  const [time, seek] = useState(0),
    [speed, rate] = useState(8),
    [playing, play] = useState(false),
    [mode, filter] = useState<Mode>("Full game"),
    [names, show] = useState(false);
  const last = time >= t.end;
  const s = sample(t, time),
    e = s.shown;
  const seen = t.spans.slice(0, s.index + 1),
    shots = seen.filter((x) => x.shot),
    goals = shots.filter((x) => x.event.phase === "goal");
  const toggle = () => {
    if (last) seek(0);
    play(last || !playing);
  };
  useEffect(() => {
    if (!playing || last) return;
    let id = 0,
      prev = performance.now();
    function tick(now: number) {
      const dt = Math.max(0, Math.min(120, now - prev)) / 1000;
      prev = now;
      seek((x) => {
        const goal = sample(t, x).goal;
        return advance(t, x, dt * (goal ? Math.min(12, speed * 4) : speed), mode);
      });
      id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, last, t, mode, speed]);
  useEffect(() => {
    function key(ev: KeyboardEvent) {
      if (ev.code === "Space" && ev.target === document.body) {
        ev.preventDefault();
        toggle();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const jump = (n: number) => {
    play(false);
    seek(n);
  };
  const replay = (n: number) => {
    filter("Full game");
    rate(2);
    seek(Math.max(0, n - 8));
    play(true);
  };
  return (
    <main className="mc">
      <div className="mc-top">
        <button
          onClick={() => {
            if (!onRecord || !time || confirm("Leave without recording this result?")) onBack();
          }}
        >
          <ArrowLeft size={16} /> {onRecord ? "Fixtures" : "Back"}
        </button>
        <strong>Match centre</strong>
        <span>ROUND {fixture.day}</span>
      </div>
      <div className="mc-score">
        {teams.map((club, j) => (
          <div
            key={club.id}
            className={"mc-team side" + j}
            style={{ "--stripe": club.color } as React.CSSProperties}
          >
            <b>{club.short}</b>
            <div>
              <small>{j ? "Away" : "Home"}</small>
              {club.name}
            </div>
            <strong>{j ? e.away : e.home}</strong>
          </div>
        ))}
        <div className="mc-clock">
          <span>{last ? "FINAL · " + match.result.finish : period(s.period)}</span>
          {last ? "FT" : s.period === 5 ? "SO" : clock(s.remaining)}
        </div>
      </div>
      <div className="mc-layout">
        <div className="mc-stage">
          <div className="mc-strip">
            <span>
              <i className={playing && !last ? "live" : ""} />
              {last ? "Final" : playing ? "Playing" : "Paused"}
            </span>
            <span>{s.period === 5 ? "Shootout" : s.period === 4 ? "3 on 3" : "5 on 5"}</span>
            <label>
              <input type="checkbox" checked={names} onChange={(ev) => show(ev.target.checked)} />{" "}
              Player names
            </label>
          </div>
          <div className="mc-ice">
            <Rink timeline={t} time={time} teams={teams} names={names} />
            {s.goal && (
              <div className="mc-flash" style={{ background: teams[+(e.side === "away")].color }}>
                Goal · {e.text}
              </div>
            )}
          </div>
          <div className="mc-call">
            <span>{last ? "FINAL" : period(s.period) + "  " + clock(s.remaining)}</span>
            {last ? teams[+(e.away > e.home)].name + " win · " + match.result.finish : s.caption}
          </div>
          <div className="mc-track">
            <input
              aria-label="Game timeline"
              type="range"
              min={0}
              max={t.end}
              step=".05"
              value={time}
              onChange={(ev) => jump(+ev.target.value)}
            />
            {goals.map((g) => (
              <i key={g.hit} style={{ left: (g.hit / t.end) * 100 + "%" }} />
            ))}
          </div>
          <div className="mc-controls">
            <button className="primary" onClick={toggle}>
              {last ? <RotateCcw /> : playing ? <Pause /> : <Play />}
              {last ? "Replay" : playing ? "Pause" : "Play match"}
            </button>
            <select
              aria-label="Playback speed"
              value={speed}
              onChange={(ev) => rate(+ev.target.value)}
            >
              {[1, 2, 4, 8, 16, 24, 60, 120].map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </select>
            <select
              aria-label="Highlights"
              value={mode}
              onChange={(ev) => filter(ev.target.value as Mode)}
            >
              {["Full game", "Chances", "Goals"].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
            {last ? (
              <button className="primary" onClick={onRecord ?? onBack}>
                {onRecord ? "Record result" : "Back"}
              </button>
            ) : (
              <button onClick={() => jump(t.end)}>
                <SkipForward /> Skip to result
              </button>
            )}
          </div>
          <div className="mc-lines">
            {teams.map((club, j) => (
              <div key={club.id}>
                <strong>{club.short}</strong>
                {s.players
                  .filter((p) => p.home === !j)
                  .map((p) => (
                    <span key={p.id}>
                      <b>{p.no}</b> {p.name.split(" ").at(-1)}
                    </span>
                  ))}
              </div>
            ))}
          </div>
        </div>
        <aside>
          <h2>Box score</h2>
          <table>
            <thead>
              <tr>
                {["Club", "1", "2", "3", "OT", "SO", "T"].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {teams.map((club, j) => (
                <tr key={club.id}>
                  <td>{club.short}</td>
                  {[1, 2, 3, 4, 5].map((p) => (
                    <td key={p}>
                      {s.period < p
                        ? "–"
                        : goals.filter(
                            (g) => g.event.period === p && g.event.side === (j ? "away" : "home"),
                          ).length}
                    </td>
                  ))}
                  <td>{j ? e.away : e.home}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {[
            [e.homeShots, "Shots on goal", e.awayShots],
            [
              e.awayShots - e.away + Number(e.period === 5 && e.away > e.home),
              "Saves",
              e.homeShots - e.home + Number(e.period === 5 && e.home > e.away),
            ],
          ].map(([a, k, b]) => (
            <div className="mc-stat" key={k}>
              <div>
                <b>{a}</b>
                {k}
                <b>{b}</b>
              </div>
              <div className="mc-bar" style={{ background: teams[1].color }}>
                <i
                  style={{
                    width: (+a + +b ? (100 * +a) / (+a + +b) : 50) + "%",
                    background: teams[0].color,
                  }}
                />
              </div>
            </div>
          ))}
          <h2>Play-by-play</h2>
          <div className="mc-feed">
            {!shots.length && <p>Opening faceoff</p>}
            {shots
              .slice()
              .reverse()
              .map((g) => (
                <button key={g.hit} onClick={() => replay(g.hit)} title="Replay at 2×">
                  <span>
                    {period(g.event.period)} · {clock(g.event.remaining)} ·{" "}
                    {teams[+(g.event.side === "away")].short}
                  </span>
                  <strong>
                    {g.event.phase === "goal" ? "GOAL · " : ""}
                    {g.event.text}
                  </strong>
                  <RotateCcw size={14} />
                </button>
              ))}
          </div>
        </aside>
      </div>
    </main>
  );
}
