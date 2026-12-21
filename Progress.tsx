import { useState } from "react";
import type { League } from "./main";
export type Checkpoint = {
  id: string;
  score: string;
  parent: string | null;
  line: string;
  date: string;
  club: string;
  slot: string;
  created: string;
};
type Seat = { name: string; team: number; plan: string; ready: boolean };
export function readBoard(line: string, version: string): Seat[] {
  const roster: Pick<Seat, "name" | "team">[] = JSON.parse(
    localStorage.getItem("gm-roster:" + line) || "[]",
  );
  const plans: Seat[] = JSON.parse(
    localStorage.getItem("gm-plans:" + version) || "[]",
  );
  return roster.map(
    (s) =>
      plans.find((p) => p.name === s.name && p.team === s.team) ?? {
        ...s,
        ready: false,
        plan: "",
      },
  );
}
export function Managers({
  d,
  line,
  block,
}: {
  d: League;
  line: string;
  block: (v: boolean) => void;
}) {
  const [seats, set] = useState(() => readBoard(line, d.version));
  const [name, rename] = useState("");
  const clubs = [
    ...new Set(d.overview.season.games.flatMap((g) => g.teams)),
  ].sort((a, b) => d.teams[a].localeCompare(d.teams[b]));
  const [team, pick] = useState(d.controlledTeam ?? clubs[0]);
  const [active, choose] = useState<number>();
  function update(rows: Seat[]) {
    localStorage.setItem(
      "gm-roster:" + line,
      JSON.stringify(rows.map(({ team, name }) => ({ team, name }))),
    );
    localStorage.setItem("gm-plans:" + d.version, JSON.stringify(rows));
    set(rows);
    block(rows.some((s) => !s.ready));
  }
  const selected = seats.find((s) => s.team === active) ?? seats[0];
  return (
    <section className="guide">
      <small>Local multiplayer prototype</small>
      <h2>GM assignments</h2>
      <p>
        Share this computer to review teams and leave instructions for the host.
        The game still controls {d.teams[d.controlledTeam ?? -1]}. Plans stay in
        Blue Line. Use ready status to coordinate before playing in NHL 27.
      </p>
      <form
        className="tools"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim() || seats.some((s) => s.team === team)) return;
          update([
            ...seats,
            { name: name.trim(), team, plan: "", ready: false },
          ]);
          choose(team);
          rename("");
        }}
      >
        <input
          aria-label="GM name"
          placeholder="GM name"
          value={name}
          maxLength={36}
          onChange={(e) => rename(e.target.value)}
        />
        <select
          aria-label="GM team"
          value={team}
          onChange={(e) => pick(Number(e.target.value))}
        >
          {clubs.map((c) => (
            <option key={c} value={c}>
              {d.teams[c]}
            </option>
          ))}
        </select>
        <button
          disabled={
            !name.trim() ||
            !clubs.includes(team) ||
            seats.some((s) => s.team === team)
          }
        >
          Assign GM
        </button>
      </form>
      <div className="tools">
        {seats.map((s) => (
          <button
            aria-pressed={selected === s}
            key={s.team}
            onClick={() => choose(s.team)}
          >
            {s.name} · {d.teams[s.team]} · {s.ready ? "Ready" : "Planning"}
          </button>
        ))}
      </div>
      {selected && (
        <>
          <p>
            {d.players
              .filter((p) => p.team === selected.team)
              .map((p) => p.name)
              .join(" · ")}
          </p>
          <div className="tools">
            <input
              style={{ flex: 1 }}
              aria-label="Instructions for host"
              placeholder="Instructions for host"
              value={selected.plan}
              maxLength={500}
              onChange={(e) =>
                update(
                  seats.map((s) =>
                    s === selected
                      ? { ...s, plan: e.target.value, ready: false }
                      : s,
                  ),
                )
              }
            />
            <button
              onClick={() =>
                update(
                  seats.map((s) =>
                    s === selected ? { ...s, ready: !s.ready } : s,
                  ),
                )
              }
            >
              {selected.ready ? "Reopen" : "Mark ready"}
            </button>
            <button onClick={() => update(seats.filter((s) => s !== selected))}>
              Release team
            </button>
          </div>
        </>
      )}
    </section>
  );
}
