import { SaveActions, submitEdit, type Choice } from "./SaveActions";
import { useState } from "react";
import type { League, Player } from "../types";

type Row = {
  offset: number;
  playerId: number;
  values: Record<string, string | number>;
};
type Review = {
  ticket: string | null;
  reviewOnly?: string[];
  registrations?: {
    club: string;
    before: number;
    after: number;
    injured: string[];
  }[];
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
  onBusy,
}: {
  d: League;
  batch: Row[];
  mode: "roster" | "prospects" | "contracts";
  year?: number;
  onBusy?: (busy: boolean) => void;
}) {
  const [busy, wait] = useState(false),
    [msg, tell] = useState(""),
    [review, set] = useState<Review>();
  async function run(choice: Choice = "export") {
    wait(true);
    onBusy?.(true);
    tell("");
    try {
      const result = await submitEdit(review ? choice : "preview", {
        version: d.version,
        offset: batch[0].offset,
        playerId: batch[0].playerId,
        batch,
        mode,
        year,
        ticket: review?.ticket,
      });
      if (review) {
        if (choice === "export")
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
      onBusy?.(false);
    }
  }
  return (
    <div>
      <div className="tools">
        {review?.reviewOnly?.length ? (
          <div role="status">
            <strong>Review only</strong>
            {review.reviewOnly.map((reason, i) => (
              <p key={i}>{reason}</p>
            ))}
            <button onClick={() => set(undefined)}>Cancel</button>
          </div>
        ) : review ? (
          <SaveActions
            d={d}
            busy={busy}
            save={run}
            cancel={() => set(undefined)}
          />
        ) : (
          <button
            disabled={busy || !batch.length || batch.length > 50}
            className="primary"
            onClick={() => run()}
          >
            Review {batch.length} players
          </button>
        )}
      </div>
      {review?.registrations && (
        <section>
          <h3>Club registrations</h3>
          {review.registrations.map((r) => (
            <p key={r.club}>
              <strong>{r.club}</strong> · {r.before} → {r.after}
              {r.injured.length > 0 && (
                <span> · Injury records for {r.injured.join(", ")}</span>
              )}
            </p>
          ))}
          <p>
            Injured players remain in these totals. Confirm injury exemptions in
            the game.
          </p>
        </section>
      )}
      {mode === "roster" && review && !review.reviewOnly?.length && (
        <>
          <p>
            Cap estimates exclude retention, buyouts and daily accrual. One
            skater per game checkpoint. Blue Line pauses for waivers and uses
            Best Lines if the game requires a lineup repair. Close any previous
            trial first.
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
  "C LW LD RD",
  "C LW LD RD",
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
export function ScratchMove({ d, p }: { d: League; p: Player }) {
  const [slot, select] = useState(""),
    [incoming, choose] = useState("");
  const options = d.players.filter(
    (t) =>
      t.team === p.team &&
      t.playerId !== p.playerId &&
      t.owner === d.controlledTeam &&
      t.statusCode === 0 &&
      !t.injury &&
      t.position !== "G",
  );
  return (
    <section className="guide">
      <h2>Scratch {p.name}</h2>
      <p>
        Choose the current lineup slot and a healthy scratch to dress. The game
        must confirm a substitution. Each change creates its own checkpoint.
      </p>
      <div className="tools">
        <select
          value={slot}
          aria-label="Outgoing skater slot"
          onChange={(e) => select(e.target.value)}
        >
          <option value="">Current slot</option>
          {units.slice(0, 7).flatMap((u, i) =>
            u.split(" ").map((pos, j) => (
              <option key={i + "-" + j} value={i + "-" + j}>
                {labels[i]} · {pos}
              </option>
            )),
          )}
        </select>
        <select
          value={incoming}
          aria-label="Dress healthy scratch"
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Replacement</option>
          {options.map((t) => (
            <option key={t.playerId} value={t.playerId}>
              {t.name} · {t.position}
            </option>
          ))}
        </select>
        {slot && incoming && (
          <Deploy
            label="Swap in isolated game"
            request={{
              version: d.version,
              scratch: {
                slot,
                outgoing: p.playerId,
                incoming: Number(incoming),
              },
            }}
          />
        )}
      </div>
    </section>
  );
}
export function LinePlan({
  version,
  ahl,
  storage,
  players,
}: {
  version: string;
  ahl: boolean;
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

      .map(([k, id]) => [k, Number(id)]),
  );
  return (
    <details className="guide">
      <summary>Line combinations · {Object.keys(active).length} / 38</summary>
      <p>
        Local plan for this checkpoint. Injured and scratched players are
        unavailable. Selecting a teammate already on another line swaps their
        places within that group. Swap dressed players within each unit. For PP
        and PK, choose players already on that unit. Auto-fill suggests a plan
        and can include unavailable players. Leave unrelated slots empty. Select
        one club per checkpoint. Close any previous trial first.
      </p>
      <div className="tools">
        {version && Object.keys(lines).length > 0 && (
          <Deploy
            request={{ version, lines, ahl }}
            label={
              "Deploy " +
              Object.keys(lines).length +
              (ahl ? " AHL" : " NHL") +
              " slots in isolated game"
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
                    .filter((p) =>
                      i >= 8
                        ? p.position !== "G"
                        : role(p.position) === role(pos),
                    )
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
