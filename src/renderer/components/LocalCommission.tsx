import { currentOnly } from "../models/commission.mjs";
import { useMemo, useState } from "react";
import type { League } from "../types";
import {
  advance,
  problems,
  receive,
  readProposal,
  status,
  type Proposal,
  type Action,
} from "../models/commission.mjs";
type Room = {
  roles: Record<number, string>;
  ready: number[];
  proposals: Proposal[];
  log: string[];
};
type Draft = { clubs: number[]; assets: number[][] };
export function LocalCommission({ d, draft }: { d: League; draft?: Draft }) {
  const [label, type] = useState(""),
    [room, select] = useState("");
  return (
    <details className="clubTools commissioner">
      <summary>Local commissioner · {room || "Choose league"}</summary>
      <p>
        Local planning only. GM names and approvals are unauthenticated. No
        network, simulation or game writes. Use the same league name in Online
        and Trade comparison. Choose a new name for another career.
      </p>
      <div className="clubFields">
        <label>
          Local league
          <input
            maxLength={60}
            value={label}
            onChange={(e) => type(e.target.value)}
          />
        </label>
        <button disabled={!label.trim()} onClick={() => select(label.trim())}>
          Open planning league
        </button>
      </div>
      {room && (
        <RoomPanel
          key={room}
          d={d}
          draft={draft}
          storage={"blue-room-v1/" + JSON.stringify(room)}
        />
      )}
    </details>
  );
}
function RoomPanel({
  d,
  draft,
  storage,
}: {
  d: League;
  draft?: Draft;
  storage: string;
}) {
  const [raw, set] = useState(() => localStorage.getItem(storage)),
    [message, tell] = useState(""),
    [pending, preview] = useState<Proposal>(),
    [club, pick] = useState(
      d.controlledTeam ?? d.overview.season.openingTeams[0],
    ),
    [name, type] = useState("");
  const clubs = d.overview.season.openingTeams;
  const owners = useMemo(() => {
    const map = new Map<number, number>();
    for (const p of d.players) {
      if (p.playerId > 0)
        map.set(
          p.playerId,
          map.has(p.playerId) ||
            p.owner !== p.team ||
            p.statusCode !== 0 ||
            !(p.term > 0)
            ? -1
            : p.owner,
        );
    }
    return map;
  }, [d]);
  let room: Room;
  try {
    room = JSON.parse(raw ?? '{"roles":{},"ready":[],"proposals":[],"log":[]}');
    if (
      !room.roles ||
      !Array.isArray(room.ready) ||
      !Array.isArray(room.log) ||
      !Array.isArray(room.proposals)
    )
      throw Error();
    room.proposals.forEach((p) => readProposal(JSON.stringify(p)));
  } catch {
    return <p role="alert">Unreadable local league. Original retained.</p>;
  }
  function run(fn: () => void) {
    tell("");
    try {
      fn();
    } catch (e) {
      tell(String(e));
    }
  }
  function save(next: Room, entry: string) {
    if (localStorage.getItem(storage) !== raw)
      throw Error("League changed elsewhere. Reopen before editing.");
    const data = JSON.stringify({ ...next, log: [entry, ...room.log] });
    localStorage.setItem(storage, data);
    set(data);
    preview(undefined);
  }
  const title = (id: number) => d.teams[id] ?? "#" + id;
  function assign() {
    const gm = name.trim();
    if (
      gm &&
      Object.values(room.roles).some(
        (n) => n.toLowerCase() === gm.toLowerCase(),
      )
    )
      throw Error("Use a unique GM name.");
    if (
      room.roles[club] &&
      !confirm("Reassign this club and invalidate its active proposals?")
    )
      return;
    const proposals = room.proposals.map((p) =>
      p.version === d.version &&
      p.clubs.includes(club) &&
      ["draft", "offered", "countered", "accepted"].includes(status(p).phase)
        ? advance(p, "invalidate", p.clubs.indexOf(club))
        : p,
    );
    save(
      {
        ...room,
        proposals,
        roles: { ...room.roles, [club]: gm },
        ready: room.ready.filter((t) => t !== club),
      },
      title(club) +
        " · " +
        (room.roles[club] || "Vacant") +
        " → " +
        (gm || "Vacant"),
    );
    type("");
  }
  const checks = (p: Proposal) => [
    ...problems(p, d.version, owners, room.proposals),
    ...p.clubs
      .filter((id) => !clubs.includes(id) || !room.roles[id])
      .map((id) => title(id) + " needs a GM"),
  ];
  function store(p: Proposal, entry: string) {
    currentOnly(p, d.version);
    const errors = checks(p);
    if (
      errors.length &&
      ["draft", "offered", "countered", "accepted", "recorded"].includes(
        status(p).phase,
      )
    )
      throw Error(errors.join(" · "));
    save(
      { ...room, proposals: receive(room.proposals, p) },
      p.id.slice(0, 8) + " · " + entry + " · revision " + status(p).revision,
    );
  }
  function create() {
    if (!draft) return;
    const p = readProposal(
      JSON.stringify({
        schema: 1,
        id: crypto.randomUUID().replaceAll("-", ""),
        version: d.version,
        clubs: draft.clubs,
        events: [{ action: "draft", side: 0, assets: draft.assets }],
      }),
    );
    store(p, "Draft created");
  }
  function download(p: Proposal) {
    const link = document.createElement("a");
    link.download = "proposal-" + p.id.slice(0, 8) + ".json";
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(p)], { type: "application/json" }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  async function read(file?: File) {
    preview(undefined);
    tell("");
    if (!file) return;
    try {
      if (file.size > 65536) throw Error("File exceeds 64 KiB.");
      const p = readProposal(await file.text());
      receive(room.proposals, p);
      preview(p);
    } catch (e) {
      tell(String(e));
    }
  }
  function summary(p: Proposal) {
    const s = status(p);
    return (
      <div>
        <strong>
          {p.id.slice(0, 8)} · Revision {s.revision} · {s.phase}
        </strong>
        {p.clubs.map((id, i) => (
          <p key={id}>
            {title(id)} · {room.roles[id] || "Vacant"} ·{" "}
            {s.approvals.includes(i) ? "Approved" : "No approval"} · Sends{" "}
            {s.assets[i]
              .map(
                (n) =>
                  (d.players.find((x) => x.playerId === n)?.name || "Unknown") +
                  " #" +
                  n +
                  " (" +
                  title(owners.get(n) ?? -1) +
                  ")",
              )
              .join(", ")}
          </p>
        ))}
        {checks(p).map((reason, i) => (
          <p role="alert" key={i}>
            {reason}
          </p>
        ))}
      </div>
    );
  }
  const previous = room.proposals.find((p) => p.id === pending?.id);
  return (
    <>
      {message && <p role="alert">{message}</p>}
      <div className="clubFields">
        <label>
          Planning club
          <select value={club} onChange={(e) => pick(+e.target.value)}>
            {clubs.map((c) => (
              <option key={c} value={c}>
                {title(c)} · {room.roles[c] || "Vacant"}{" "}
                {room.ready.includes(c) ? "· Ready" : ""}
              </option>
            ))}
          </select>
        </label>
        <label>
          GM name (blank vacates)
          <input
            maxLength={50}
            value={name}
            onChange={(e) => type(e.target.value)}
          />
        </label>
        <button onClick={() => run(assign)}>Assign GM</button>
        <button
          disabled={!room.roles[club]}
          onClick={() =>
            run(() => {
              const ready = room.ready.includes(club);
              save(
                {
                  ...room,
                  ready: ready
                    ? room.ready.filter((t) => t !== club)
                    : [...room.ready, club],
                },
                title(club) + (ready ? " not ready" : " ready"),
              );
            })
          }
        >
          {room.ready.includes(club) ? "Clear readiness" : "Mark ready"}
        </button>
      </div>
      <p>
        {room.ready.length} ready ·{" "}
        {clubs.filter((id) => !room.roles[id]).length} vacant. Readiness is
        advisory. Assign both GMs before offering players with unique positive
        IDs.
      </p>
      {draft ? (
        <button
          disabled={draft.assets.some((a) => !a.length)}
          onClick={() => run(create)}
        >
          Draft two-sided proposal
        </button>
      ) : (
        <p>
          Select both sides in Roster → Trade comparison to draft or counter.
        </p>
      )}
      <label>
        Preview proposal JSON
        <input
          type="file"
          accept=".json"
          onChange={(e) => {
            void read(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>
      {pending && (
        <fieldset>
          <legend>
            Dry run · Verify both sides and history before importing
          </legend>
          {previous ? summary(previous) : <p>New proposal</p>}
          <p>
            Incoming · {pending.events.length - (previous?.events.length ?? 0)}{" "}
            added decisions
          </p>
          {summary(pending)}
          <button
            disabled={!!checks(pending).length}
            onClick={() =>
              run(() => {
                if (
                  confirm(
                    "Record this local proposal and its unauthenticated decisions?",
                  )
                )
                  store(pending, "Imported");
              })
            }
          >
            Confirm import
          </button>
          <button onClick={() => preview(undefined)}>Cancel preview</button>
        </fieldset>
      )}
      <h3>
        Review queue ·{" "}
        {
          room.proposals.filter(
            (p) => p.version === d.version && status(p).phase === "accepted",
          ).length
        }{" "}
        awaiting commissioner
      </h3>
      {room.proposals.map((p) => {
        const s = status(p),
          active = ["offered", "countered"].includes(s.phase),
          other = 1 - s.author;
        function button(
          action: Action,
          side: number,
          label: string,
          assets?: number[][],
        ) {
          if (p.version !== d.version) return null;
          return (
            <button
              key={action + side}
              onClick={() =>
                run(() => {
                  if (confirm(label + " on revision " + s.revision + "?"))
                    store(advance(p, action, side, assets), label);
                })
              }
            >
              {label}
            </button>
          );
        }
        const gm = (i: number) => room.roles[p.clubs[i]] || title(p.clubs[i]);
        return (
          <fieldset key={p.id}>
            <legend>
              {title(p.clubs[0])} ↔ {title(p.clubs[1])}
            </legend>
            {summary(p)}
            {p.version !== d.version && (
              <p>
                Archived revision · Decisions retained. Start a new proposal for
                this snapshot.
              </p>
            )}
            <div className="clubFields">
              {s.phase === "draft" &&
                button("offer", s.author, gm(s.author) + " offer")}
              {active &&
                [0, 1]
                  .filter((i) => !s.approvals.includes(i))
                  .map((i) => button("approve", i, gm(i) + " approve"))}
              {active &&
                draft &&
                p.clubs.every((c, i) => c === draft.clubs[i]) &&
                button(
                  "counter",
                  other,
                  gm(other) + " counter with current selection",
                  draft.assets,
                )}
              {active && button("reject", other, gm(other) + " reject")}
              {(active || s.phase === "draft") &&
                button("withdraw", s.author, gm(s.author) + " withdraw")}
              {s.phase === "accepted" && (
                <>
                  {button("decide", 0, "Commissioner record approval")}
                  {button("decline", 0, "Commissioner decline")}
                </>
              )}
              <button onClick={() => download(p)}>Export proposal</button>
            </div>
            <details>
              <summary>Decision history</summary>
              <ol>
                {p.events.map((e, i) => (
                  <li key={i}>
                    {["decide", "decline"].includes(e.action)
                      ? "Commissioner"
                      : title(p.clubs[e.side])}{" "}
                    · {e.action}{" "}
                    {e.assets?.map((side) => side.join(", ")).join(" ↔ ")}
                  </li>
                ))}
              </ol>
            </details>
          </fieldset>
        );
      })}
      <details>
        <summary>Local audit · {room.log.length}</summary>
        <ol>
          {room.log.map((entry, i) => (
            <li key={i}>{entry}</li>
          ))}
        </ol>
      </details>
    </>
  );
}
