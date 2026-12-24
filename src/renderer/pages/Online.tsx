import { useSort } from "../components/SortHeading";
import { LocalCommission } from "../components/LocalCommission";
import { WorkspaceDialog } from "../components/WorkspacePanels";
import { SaveActions, submitEdit, type Choice } from "../components/SaveActions";
import { useEffect, useState } from "react";
import { create } from "zustand";
import type { League } from "../types";

type Member = {
  id: number;
  name: string;
  pos: string;
  ovr: number | null;
  speed: number | null;
};
type Club = {
  version: string;
  team: number;
  club: string;
  date: string | null;
  roster: Member[];
};
const spots = [
  "LW 1",
  "C 1",
  "RW 1",
  "LW 2",
  "C 2",
  "RW 2",
  "LW 3",
  "C 3",
  "RW 3",
  "LW 4",
  "C 4",
  "RW 4",
  "LD 1",
  "RD 1",
  "LD 2",
  "RD 2",
  "LD 3",
  "RD 3",
  "G 1",
  "G 2",
];
type Lines = (number | null)[];
const role = (pos: string) =>
  pos === "G" ? "G" : ["LD", "RD"].includes(pos) ? "D" : "F";
function validLines(club: Club, lines: Lines) {
  const used = new Set<number>();
  return (
    Array.isArray(lines) &&
    lines.length === spots.length &&
    lines.every((id, i) => {
      if (id === null) return true;
      if (!Number.isInteger(id) || used.has(id)) return false;
      used.add(id);
      return club.roster.some(
        (p) => p.id === id && role(p.pos) === role(spots[i].split(" ")[0]),
      );
    })
  );
}
function best(club: Club): Lines {
  const sorted = [...club.roster].sort((a, b) => (b.ovr ?? 0) - (a.ovr ?? 0));
  return spots.map((slot) => {
    const pos = slot.split(" ")[0];
    let i = sorted.findIndex((p) => p.pos === pos);
    if (i < 0) i = sorted.findIndex((p) => role(p.pos) === role(pos));
    return i < 0 ? null : sorted.splice(i, 1)[0].id;
  });
}
type Plan = {
  lines: Lines;
  version: string;
  ready: boolean;
  note: string;
  id: number | null;
  speed: number | null;
};
type Link = {
  key: string;
  host: boolean;
  team: number;
  club?: Club;
  status: string;
  code: string;
  pc: RTCPeerConnection;
  channel?: RTCDataChannel;
  plan?: Plan;
  reply?: string;
};
export const useOnline = create<{ links: Link[] }>(() => ({ links: [] }));
const links = () => useOnline.getState().links;
function update(link: Link, delta: Partial<Link>) {
  Object.assign(link, delta);
  useOnline.setState({ links: [...links()] });
}
function close(link: Link) {
  useOnline.setState({ links: links().filter((l) => l !== link) });
  link.channel?.close();
  link.pc.close();
}
function packet(l: Link, value: unknown) {
  if (l.channel?.readyState === "open") l.channel.send(JSON.stringify(value));
}
function club(d: League, team: number): Club {
  return {
    team,
    club: d.teams[team],
    version: d.version,
    date: d.overview.simulationDate,
    roster: d.players
      .filter((p) => p.team === team)
      .map((p) => ({
        id: p.playerId,
        name: p.name,
        pos: p.position,
        ovr: p.bio.overall,
        speed: p.bio.attributes.Speed ?? null,
      })),
  };
}
export function syncOnline(d: League, previous?: League) {
  for (const l of links().filter((l) => l.host)) {
    if (l.club?.version === d.version) continue;
    if (!previous || previous.version !== l.club?.version || !d.teams[l.team]) {
      close(l);
      continue;
    }
    update(l, { club: club(d, l.team), plan: undefined, reply: "" });
    packet(l, { club: l.club });
  }
}
function bind(l: Link, c: RTCDataChannel) {
  if (l.channel || c.label !== "blue-line") {
    c.close();
    return;
  }
  l.channel = c;
  c.onopen = () => {
    update(l, { status: "Connected", code: "" });
    if (l.host) packet(l, { club: l.club });
  };
  c.onclose = () => update(l, { status: "Disconnected", plan: undefined });
  c.onmessage = ({ data }) => {
    try {
      if (typeof data !== "string" || data.length > 48000) throw Error();
      const msg = JSON.parse(data);
      if (!l.host) {
        if (typeof msg.reply === "string") {
          update(l, { reply: msg.reply.slice(0, 240) });
          return;
        }
        const b = msg.club;
        if (
          !b ||
          typeof b.version !== "string" ||
          typeof b.club !== "string" ||
          typeof b.date !== "string" ||
          !Array.isArray(b.roster) ||
          b.roster.length > 160 ||
          !b.roster.every(
            (p: Member) =>
              Number.isInteger(p.id) &&
              typeof p.name === "string" &&
              typeof p.pos === "string" &&
              (p.speed === null || Number.isInteger(p.speed)) &&
              (p.ovr === null || Number.isInteger(p.ovr)),
          )
        )
          throw Error();
        update(l, { club: b, plan: undefined, reply: "" });
        return;
      }
      const p = msg.plan;
      if (!l.club || !p || p.version !== l.club.version) {
        packet(l, { reply: "Turn changed. Refresh your instructions." });
        return;
      }
      if (
        typeof p.note !== "string" ||
        p.note.length > 500 ||
        typeof p.ready !== "boolean"
      )
        throw Error();
      if (!validLines(l.club, p.lines)) throw Error();
      if (p.id !== null) {
        const roster = l.club.roster.filter((r) => r.id === p.id);
        if (
          roster.length !== 1 ||
          roster[0].pos === "G" ||
          !roster[0].speed ||
          !Number.isInteger(p.speed) ||
          p.speed < 1 ||
          p.speed > 99
        )
          throw Error();
      } else if (p.speed !== null) throw Error();
      const plan = {
        version: l.club.version,
        ready: p.ready,
        note: p.note,
        id: p.id,
        speed: p.speed,
        lines: p.lines,
      };
      localStorage.setItem(
        "received:" + l.club.version + ":" + l.team,
        JSON.stringify(plan),
      );
      update(l, { plan });
      packet(l, {
        reply: p.ready ? "Ready · Sent to host" : "Host notified · Planning",
      });
    } catch {
      c.close();
    }
  };
}
async function describe(pc: RTCPeerConnection, type: "offer" | "answer") {
  await pc.setLocalDescription(
    type === "offer" ? await pc.createOffer() : await pc.createAnswer(),
  );
  if (pc.iceGatheringState !== "complete")
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 9000);
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === "complete") {
          clearTimeout(timer);
          resolve();
        }
      };
    });
  const sdp = pc.localDescription?.sdp;
  if (!sdp?.includes("a=candidate:"))
    throw Error("No connection candidates. Check your network or relay.");
  return JSON.stringify({ type, sdp });
}
function decode(code: string, type: "offer" | "answer") {
  if (code.length > 32000) throw Error("Connection code too long");
  const data = JSON.parse(code);
  if (
    data.type !== type ||
    typeof data.sdp !== "string" ||
    !data.sdp.includes("m=application") ||
    /m=(audio|video)/.test(data.sdp)
  )
    throw Error("Expected a Blue Line " + type);
  return { type, sdp: data.sdp };
}
async function connect(
  d: League | undefined,
  team: number,
  offer: string,
  server: string,
  user: string,
  password: string,
) {
  const host = !!d;
  if (host && links().some((l) => l.host && l.team === team))
    throw Error("This club already has a GM invitation.");
  if (!host && links().some((l) => !l.host))
    throw Error("Leave your current session first.");
  if (server && !/^(stun|turn|turns):/i.test(server))
    throw Error("Enter a STUN or TURN address.");
  const pc = new RTCPeerConnection({
    iceServers: server
      ? [{ urls: server, username: user, credential: password }]
      : [],
  });
  const l: Link = {
    key: crypto.randomUUID(),
    host,
    team,
    pc,
    club: d ? club(d, team) : undefined,
    status: "Preparing",
    code: "",
  };
  useOnline.setState({ links: [...links(), l] });
  pc.onconnectionstatechange = () => {
    if (["failed", "disconnected", "closed"].includes(pc.connectionState))
      update(l, { status: "Disconnected", plan: undefined });
    else if (
      pc.connectionState === "connected" &&
      l.channel?.readyState === "open"
    )
      update(l, { status: "Connected" });
  };
  try {
    if (host) bind(l, pc.createDataChannel("blue-line"));
    else {
      pc.ondatachannel = (e) => bind(l, e.channel);
      await pc.setRemoteDescription(decode(offer, "offer"));
    }
    const code = await describe(pc, host ? "offer" : "answer");
    update(l, {
      status: host ? "Waiting for response" : "Send response to host",
      code,
    });
  } catch (e) {
    close(l);
    throw e;
  }
}
function Turn({ l, d }: { l: Link; d?: League }) {
  const b = l.club!;
  const [lines, arrange] = useState<Lines>(
    () => l.plan?.lines ?? spots.map(() => null),
  );
  const [note, write] = useState(l.plan?.note ?? ""),
    [id, pick] = useState(""),
    [speed, set] = useState(80),
    [msg, report] = useState("");
  const [review, show] = useState<{ ticket: string; plan: Plan }>();
  const [busy, wait] = useState(false);
  function send(ready: boolean) {
    const plan = {
      ready,
      note,
      lines,
      version: b.version,
      id: id ? Number(id) : null,
      speed: id ? speed : null,
    };
    packet(l, { plan });
    update(l, { plan, reply: "Sending…" });
  }
  const p = l.plan;
  const shown = l.host ? p?.lines : lines;
  const player =
    p && p.id !== null ? b.roster.find((r) => r.id === p.id) : null;
  async function apply(choice: Choice = "export") {
    if (
      !d ||
      !p ||
      !player ||
      p !== l.plan ||
      p.version !== d.version ||
      d.version !== b.version
    )
      return;
    const found = d.players.filter(
      (r) => r.team === l.team && r.playerId === p.id,
    );
    if (found.length !== 1) return;
    const row = found[0],
      ticket = review?.plan === p ? review.ticket : undefined;
    wait(true);
    try {
      const out = (await submitEdit(ticket ? choice : "preview", {
        version: d.version,
        offset: row.offset,
        playerId: row.playerId,
        values: { active_speed: p.speed },
        ticket,
      })) as { ticket: string; folder: string };
      if (ticket) {
        show(undefined);
        report(
          choice === "overwrite"
            ? "Saved and verified."
            : "Verified copy · " + out.folder,
        );
        packet(l, {
          reply:
            choice === "overwrite"
              ? "Host saved the approved changes."
              : "Host exported a separate copy. Active save unchanged.",
        });
      } else {
        show({ ticket: out.ticket, plan: p });
        report("Review complete.");
      }
    } catch (e) {
      report(String(e));
      show(undefined);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <p>
        {b.date} · {b.roster.length} players · {p?.ready ? "Ready" : "Planning"}
      </p>
      {shown && (
        <details>
          <summary>
            Depth chart · {shown.filter((x) => x !== null).length} of 20
            positions
          </summary>
          <p>
            These assignments are shared with the host for this turn. Faceoff’s
            in-game lines stay unchanged.
          </p>
          {!l.host && (
            <div className="tools">
              <button onClick={() => arrange(best(b))}>
                Suggest lines by overall
              </button>
              <button onClick={() => arrange(spots.map(() => null))}>
                Clear lines
              </button>
            </div>
          )}
          <div className="studioForm">
            {spots.map((slot, i) => (
              <label key={slot}>
                {slot}
                {l.host ? (
                  <strong>
                    {b.roster.find((r) => r.id === shown[i])?.name ?? "Open"}
                  </strong>
                ) : (
                  <select
                    value={shown[i] ?? ""}
                    onChange={(e) => {
                      const id =
                        e.target.value === "" ? null : Number(e.target.value);
                      arrange(
                        shown.map((v, n) =>
                          n === i ? id : v === id ? shown[i] : v,
                        ),
                      );
                    }}
                  >
                    <option value="">Open</option>
                    {b.roster
                      .filter((m) => role(m.pos) === role(slot.split(" ")[0]))
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} · {m.ovr}
                        </option>
                      ))}
                  </select>
                )}
              </label>
            ))}
          </div>
        </details>
      )}
      {l.host ? (
        <>
          <p>{p?.note || "No instructions yet."}</p>
          {player && (
            <div className="tools">
              <strong>
                {player.name} · Speed {player.speed} → {p?.speed}
              </strong>
              {d && review && review.plan === p ? (
                <SaveActions
                  d={d}
                  busy={busy}
                  save={apply}
                  cancel={() => {
                    show(undefined);
                    report("");
                  }}
                />
              ) : (
                <button disabled={busy} onClick={() => apply()}>
                  Review proposal
                </button>
              )}
            </div>
          )}
          <p>{msg}</p>
        </>
      ) : (
        <>
          <textarea
            aria-label="GM instructions"
            maxLength={500}
            value={note}
            onChange={(e) => write(e.target.value)}
            placeholder="Lineup, trade or roster instructions for the host"
          />
          <div className="tools">
            <select
              aria-label="Propose speed edit"
              value={id}
              onChange={(e) => {
                pick(e.target.value);
                set(
                  b.roster.find((r) => String(r.id) === e.target.value)
                    ?.speed ?? 80,
                );
              }}
            >
              <option value="">No rating proposal</option>
              {b.roster
                .filter((r) => r.pos !== "G" && r.speed)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} · Speed {r.speed}
                  </option>
                ))}
            </select>
            {id && (
              <label>
                Speed{" "}
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={speed}
                  onChange={(e) => set(Number(e.target.value))}
                />
              </label>
            )}
            <button
              disabled={
                !!id && (!Number.isInteger(speed) || speed < 1 || speed > 99)
              }
              onClick={() => send(false)}
            >
              Send plan
            </button>
            <button
              className="primary"
              disabled={
                !!id && (!Number.isInteger(speed) || speed < 1 || speed > 99)
              }
              onClick={() => send(true)}
            >
              Send and mark ready
            </button>
          </div>
          <p role="status">{l.reply}</p>
        </>
      )}
      <details>
        <summary>Team roster</summary>
        <SharedRoster roster={b.roster} />
      </details>
    </>
  );
}
function Room({ l, d }: { l: Link; d?: League }) {
  const [answer, set] = useState(""),
    [msg, report] = useState("");
  async function accept() {
    try {
      await l.pc.setRemoteDescription(decode(answer, "answer"));
      set("");
      report("");
    } catch (e) {
      report(String(e));
    }
  }
  return (
    <section className="guide">
      <small>
        {l.host ? "Host" : "GM"} · {l.status}
      </small>
      <h2>{l.club?.club ?? "Guest connection"}</h2>
      {l.code && (
        <>
          <label>
            {l.host ? "Invitation" : "Response"}
            <textarea
              readOnly
              onFocus={(e) => e.target.select()}
              value={l.code}
            />
          </label>
          {l.host && (
            <>
              <textarea
                placeholder="Paste GM response"
                value={answer}
                onChange={(e) => set(e.target.value)}
              />
              <button disabled={!answer} onClick={accept}>
                Accept GM
              </button>
            </>
          )}
        </>
      )}
      {l.status === "Connected" && l.club && (
        <Turn key={l.club.version} l={l} d={d} />
      )}
      <p>{msg}</p>
      <button onClick={() => close(l)}>
        {l.host ? "Release club" : "Leave session"}
      </button>
    </section>
  );
}
export function Online({ d }: { d?: League }) {
  const rooms = useOnline((s) => s.links);
  const [team, pick] = useState(d?.controlledTeam ?? 0),
    [code, set] = useState(""),
    [msg, report] = useState("");
  const [server, url] = useState(""),
    [user, login] = useState(""),
    [password, pass] = useState("");
  async function start(host: boolean) {
    report("");
    try {
      await connect(
        host ? d : undefined,
        team,
        code.trim(),
        server.trim(),
        user,
        password,
      );
      set("");
    } catch (e) {
      report(String(e));
    }
  }
  return (
    <main className="work online viewport-workspace">
      <h1>Online league</h1>
      <div className="online-layout">
      <section className="online-connect">
        <h2>Connect a GM</h2>
        <p>
          The host assigns a team and shares its invitation privately. The GM
          pastes it here and sends the response back. The host accepts only the
          intended GM’s response. Codes may include network addresses.
        </p>
        <p>
          Guests get their team roster and can set a depth chart and submit
          plans and a speed change for review. Only the host can export. Play or
          simulate in NHL 27, then reload the saved results.
        </p>
        <WorkspaceDialog label="Network settings">
          <p>
            Direct connections work on a reachable network or private VPN. For
            internet play enter a STUN or TURN server before generating codes.
            Some networks require TURN. Credentials stay in this view.
          </p>
          <div className="tools">
            <input
              placeholder="STUN or TURN URL"
              value={server}
              onChange={(e) => url(e.target.value)}
            />
            <input
              placeholder="Relay username"
              value={user}
              onChange={(e) => login(e.target.value)}
            />
            <input
              type="password"
              placeholder="Relay password"
              value={password}
              onChange={(e) => pass(e.target.value)}
            />
          </div>
        </WorkspaceDialog>
        {d && (
          <div className="tools">
            <select
              value={team}
              aria-label="Invite club"
              onChange={(e) => pick(Number(e.target.value))}
            >
              {[...new Set(d.overview.season.games.flatMap((g) => g.teams))]
                .sort((a, b) => d.teams[a].localeCompare(d.teams[b]))
                .map((t) => (
                  <option key={t} value={t}>
                    {d.teams[t]}
                  </option>
                ))}
            </select>
            <button className="primary" onClick={() => start(true)}>
              Create invitation
            </button>
          </div>
        )}
        {!rooms.some((r) => !r.host) && (
          <>
            <textarea
              maxLength={32000}
              placeholder="Paste host invitation"
              value={code}
              onChange={(e) => set(e.target.value)}
            />
            <button disabled={!code} onClick={() => start(false)}>
              Join as GM
            </button>
          </>
        )}
        <p role="alert">{msg}</p>
      </section>
      <section className="online-sessions">
        <h2>GM sessions</h2>
        {d && <WorkspaceDialog label="Local commissioner"><LocalCommission key={d.version} d={d} /></WorkspaceDialog>}
        {rooms.length === 0 && <p>No GM sessions open.</p>}
        <div className="session-list">{rooms.map((l, index) => (
          <WorkspaceDialog key={l.key} label={l.club?.club ?? `Guest connection ${index + 1}`} detail={l.status}>
            <Room l={l} d={d} />
          </WorkspaceDialog>
        ))}</div>
      </section>
      </div>
    </main>
  );
}
type Shared = { id: number | string; name: string; pos: string; ovr: number | null };
function SharedRoster({ roster }: { roster: Shared[] }) {
  const { rows, headings } = useSort(roster, [
    { key: "name", label: "Player", value: (r) => r.name },
    { key: "pos", label: "Position", value: (r) => r.pos },
    { key: "ovr", label: "OVR", value: (r) => r.ovr },
  ]);
  return <table><thead><tr>{headings}</tr></thead><tbody>
    {rows.map((r) => <tr key={r.id}><td>{r.name}</td><td>{r.pos}</td><td>{r.ovr}</td></tr>)}
  </tbody></table>;
}
