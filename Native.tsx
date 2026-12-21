import { useState } from "react";
import type { League, Player } from "./main";

type Row = {
  offset: number;
  playerId: number;
  values: Record<string, string | number>;
};
type Review = {
  ticket: string;
  changes: {
    player: string;
    label: string;
    before: string | number;
    after: string | number;
  }[];
};
function Deploy({ request, label }: { request: object; label: string }) {
  const [busy, wait] = useState(false),
    [message, tell] = useState("");
  async function run() {
    wait(true);
    tell(
      "Starting an isolated game. Leave the trial controls untouched until the checkpoint is ready.",
    );
    try {
      tell(await window.ice.trial("deploy", request));
    } catch (e) {
      tell(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="tools">
      <button className="primary" disabled={busy} onClick={run}>
        {label}
      </button>
      <span role="status">{message}</span>
    </div>
  );
}
export function NativeBatch({
  d,
  batch,
  mode,
  year,
}: {
  d: League;
  batch: Row[];
  mode: "roster" | "prospects";
  year?: number;
}) {
  const [busy, wait] = useState(false),
    [msg, tell] = useState(""),
    [review, set] = useState<Review>();
  async function run() {
    wait(true);
    tell("");
    try {
      const result = await window.ice.edit(review ? "export" : "preview", {
        version: d.version,
        offset: batch[0].offset,
        playerId: batch[0].playerId,
        batch,
        mode,
        year,
        ticket: review?.ticket,
      });
      if (review) {
        tell(
          "Verified export saved in " + (result as { folder: string }).folder,
        );
        set(undefined);
      } else set(result as Review);
    } catch (e) {
      set(undefined);
      tell(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div>
      <div className="tools">
        <button
          disabled={busy || batch.length < 1 || batch.length > 50}
          className="primary"
          onClick={run}
        >
          {review
            ? "Export verified copy"
            : "Review " + batch.length + " players"}
        </button>
        {review && (
          <button disabled={busy} onClick={() => set(undefined)}>
            Cancel review
          </button>
        )}
      </div>
      {mode === "roster" && review && (
        <>
          <p>
            One skater per game checkpoint. Blue Line pauses for waivers and
            uses Best Lines if the game requires a lineup repair. Close any
            previous trial first.
          </p>
          {batch.length === 1 ? (
            <Deploy
              request={{
                version: d.version,
                move: {
                  playerId: batch[0].playerId,
                  team: batch[0].values.roster_team,
                },
              }}
              label="Apply move in isolated game"
            />
          ) : (
            <p>Choose a single move for game automation.</p>
          )}
        </>
      )}
      {review && (
        <table>
          <thead>
            <tr>
              <th>Player</th>
              <th>Field</th>
              <th>Current</th>
              <th>Proposed</th>
            </tr>
          </thead>
          <tbody>
            {review.changes.map((r, i) => (
              <tr key={i}>
                <td>{r.player}</td>
                <td>{r.label}</td>
                <td>{r.before}</td>
                <td>{r.after}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p role="status">{busy ? "Checking the save…" : msg}</p>
    </div>
  );
}
const units = [
  "LW C RW",
  "LW C RW",
  "LW C RW",
  "LW C RW",
  "LD RD",
  "LD RD",
  "LD RD",
  "G G",
  "LW C RW LD RD",
  "LW C RW LD RD",
  "C RW LD RD",
  "C RW LD RD",
];
const labels = [
  "Line 1",
  "Line 2",
  "Line 3",
  "Line 4",
  "Pair 1",
  "Pair 2",
  "Pair 3",
  "Goalies",
  "PP 1",
  "PP 2",
  "PK 1",
  "PK 2",
];
const role = (p: string) =>
  p === "G" ? "G" : p === "LD" || p === "RD" ? "D" : "F";
const group = (i: number) => (i < 8 ? 0 : i < 10 ? 1 : 2);
export function LinePlan({
  version,
  storage,
  players,
}: {
  version?: string;
  storage: string;
  players: Player[];
}) {
  const pool = players
    .filter((p) => !p.injury)
    .sort((a, b) => (b.bio.overall ?? 0) - (a.bio.overall ?? 0));
  const [slots, set] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem(storage) || "{}") || {};
    } catch {
      return {};
    }
  });
  const save = (s: typeof slots) => {
    localStorage.setItem(storage, JSON.stringify(s));
    set(s);
  };
  const active = Object.fromEntries(
    Object.entries(slots).filter(([, id]) =>
      pool.some((p) => String(p.playerId) === id),
    ),
  );
  function fill() {
    const s = { ...active };
    units.forEach((unit, i) =>
      unit.split(" ").forEach((pos, j) => {
        const k = i + "-" + j;
        if (s[k]) return;
        const choices = pool.filter(
          (p) =>
            role(p.position) === role(pos) &&
            !Object.entries(s).some(
              ([key, id]) =>
                group(parseInt(key)) === group(i) && String(p.playerId) === id,
            ),
        );
        const best = choices.find((p) => p.position === pos) ?? choices[0];
        if (best) s[k] = String(best.playerId);
      }),
    );
    save(s);
  }
  const lines = Object.fromEntries(
    Object.entries(active)
      .filter(([k]) => parseInt(k) < 7)
      .map(([k, id]) => [k, Number(id)]),
  );
  return (
    <details className="guide">
      <summary>Line combinations · {Object.keys(active).length} / 38</summary>
      <p>
        Local plan for this checkpoint. Injured and scratched players are
        unavailable. Selecting a teammate already on another line swaps their
        places within that group. Only dressed NHL forwards and defense pairs
        deploy automatically. Leave unneeded slots empty. Goalies, special teams
        and affiliate lines stay local. Close any previous trial first.
      </p>
      <div className="tools">
        {version && Object.keys(lines).length > 0 && (
          <Deploy
            request={{ version, lines }}
            label={
              "Deploy " +
              Object.keys(lines).length +
              " even-strength slots in isolated game"
            }
          />
        )}
        <button onClick={fill}>Fill vacancies by overall</button>
        <button onClick={() => save({})}>Clear lines</button>
      </div>
      {units.map((unit, i) => (
        <div className="tools" key={i}>
          <strong>{labels[i]}</strong>
          {unit.split(" ").map((pos, j) => {
            const k = i + "-" + j;
            return (
              <label key={k}>
                {pos}{" "}
                <select
                  aria-label={labels[i] + " " + pos + " " + (j + 1)}
                  value={active[k] ?? ""}
                  onChange={(e) => {
                    const id = e.target.value;
                    const s = { ...active };
                    const old = Object.keys(s).find(
                      (key) =>
                        group(parseInt(key)) === group(i) && s[key] === id,
                    );
                    if (old) s[old] = s[k] ?? "";
                    s[k] = id;
                    save(s);
                  }}
                >
                  <option value="">Open</option>
                  {pool
                    .filter((p) => role(p.position) === role(pos))
                    .map((p) => (
                      <option key={p.playerId} value={p.playerId}>
                        {p.name} · {p.position} {p.bio.overall}
                      </option>
                    ))}
                </select>
              </label>
            );
          })}
        </div>
      ))}
    </details>
  );
}

export function DraftMap({
  d,
  year,
  players,
}: {
  d: League;
  year: number;
  players: {
    id: string;
    first: string;
    last: string;
    position: string;
    shot: string;
  }[];
}) {
  const [links, link] = useState<Record<string, string>>({});
  const eligible = d.players.filter((p) => p.prospectYear === year);
  const batch: Row[] = [];
  for (const p of players) {
    const r = eligible.find(
      (t) => String(t.offset) === links[p.id] && t.position === p.position,
    );
    if (r)
      batch.push({
        offset: r.offset,
        playerId: r.playerId,
        values: {
          first_name: p.first.trim(),
          last_name: p.last.trim(),
          shoots: p.shot === "Right" ? 1 : 0,
          portrait_flag: 0,
        },
      });
  }
  return (
    <section className="guide">
      <small>Franchise draft pool</small>
      <h2>
        {eligible.length} unowned prospects · {year}
      </h2>
      <p>
        Match up to 50 created players to undrafted records of the same
        position. Only the names, handedness and portrait visibility change.
        Birth date, ratings, team, eligibility and record ID stay with the
        existing prospect.
      </p>
      {!players.length && (
        <p>Create or import a class above to begin mapping.</p>
      )}
      {players.map((p) => (
        <div className="tools" key={p.id}>
          <strong>
            {p.first} {p.last} · {p.position}
          </strong>
          <select
            value={links[p.id] ?? ""}
            aria-label={"Replace prospect for " + p.first + " " + p.last}
            onChange={(e) => link({ ...links, [p.id]: e.target.value })}
          >
            <option value="">Leave unmapped</option>
            {eligible
              .filter((t) => t.position === p.position)
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((t) => (
                <option
                  key={t.offset}
                  value={t.offset}
                  disabled={
                    links[p.id] !== String(t.offset) &&
                    Object.values(links).includes(String(t.offset))
                  }
                >
                  {t.name} · {d.teams[t.team]} · {t.bio.overall} OVR
                </option>
              ))}
          </select>
        </div>
      ))}
      {batch.length > 50 && <p>Reduce the selection to 50 players.</p>}
      {batch.length > 0 && (
        <NativeBatch
          key={JSON.stringify(batch)}
          d={d}
          batch={batch}
          mode="prospects"
          year={year}
        />
      )}
    </section>
  );
}
