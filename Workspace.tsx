import { useEffect, useState, useRef } from "react";
import { create } from "zustand";
import {
  Settings2,
  PencilRuler,
  LayoutDashboard,
  Users,
  Database,
  ChartNoAxesCombined,
  Wallet,
  CalendarDays,
  FolderOpen,
  RefreshCw,
  Download,
  Images,
  Search,
  Camera,
  ChevronRight,
} from "lucide-react";
import type { League, Player } from "./main";
import { matches } from "./Hockey";

import { Managers, readBoard, type Checkpoint } from "./Progress";
const media = create<{ rev: number }>(() => ({ rev: 0 }));
export function Avatar({ p, large = false }: { p: Player; large?: boolean }) {
  const rev = media((s) => s.rev);
  const [src, set] = useState<string | null>(null);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    set(null);
    let valid = true;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      window.ice
        .photos("get", p.offset)
        .then((url) => {
          if (valid) set(url || null);
        })
        .catch(() => {});
    });
    observer.observe(ref.current!);
    return () => {
      valid = false;
      observer.disconnect();
    };
  }, [p, rev]);
  return (
    <span
      aria-hidden
      ref={ref}
      className={"avatar" + (large ? " heroPhoto" : "")}
    >
      {src ? (
        <img alt="" src={src} />
      ) : (
        p.name
          .split(/\s+/)
          .map((x) => x[0])
          .join("")
          .slice(0, 2)
      )}
    </span>
  );
}
export function PhotoControls({ p }: { p?: Player }) {
  const [msg, set] = useState("");
  async function change(action: string) {
    try {
      if (action === "game") set("Reading local game portraits...");
      const result = await window.ice.photos(action, p?.offset);
      if (result) {
        media.setState((s) => ({ rev: s.rev + 1 }));
        set(result);
      }
    } catch (e) {
      set(String(e));
    }
  }
  return (
    <div className="photoTools">
      {p ? (
        <>
          <button onClick={() => change("choose")}>
            <Camera size={15} /> Choose photo
          </button>
          <button onClick={() => change("reset")}>Reset photo</button>
        </>
      ) : (
        <>
          <button onClick={() => change("game")}>Scan game media</button>
          <button onClick={() => change("folder")}>
            <Images size={17} /> Link photo folder
          </button>
          <button onClick={() => change("unlink")}>Unlink folder</button>
        </>
      )}
      {msg && <span role="status">{msg}</span>}
    </div>
  );
}
const tabs = [
  ["Overview", LayoutDashboard],
  ["Roster", Users],
  ["League", Database],
  ["Statistics", ChartNoAxesCombined],
  ["Salary cap", Wallet],
  ["Results", CalendarDays],
  ["Online", Users],
  ["Studio", PencilRuler],
  ["Settings", Settings2],
  ["Photos", Images],
] as const;
type Props = {
  d: League;
  page: string;
  navigate: (page: string) => void;
  open: (p: Player) => void;
  run: (a: "open" | "refresh" | "export") => void;
  busy: boolean;
  status: string;
};
export function Shell({ d, page, navigate, open, run, busy, status }: Props) {
  const [q, set] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const found = q.trim()
    ? d.players.filter((p) => matches(p.name, q)).slice(0, 7)
    : [];
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const pick = (p: Player) => {
    open(p);
    set("");
  };
  return (
    <header className="management">
      <nav>
        <div className="brand">
          <i />
          Blue Line
        </div>
        <div className="club">
          {d.controlledTeam !== null && <Crest d={d} team={d.controlledTeam} />}
          <small>Franchise</small>
          <strong>
            {d.controlledTeam === null ? d.slot : d.teams[d.controlledTeam]}
          </strong>
        </div>
        {tabs.map(([name, Icon]) => (
          <button
            key={name}
            title={name}
            aria-label={name}
            aria-current={page === name ? "page" : undefined}
            onClick={() => {
              set("");
              navigate(name);
            }}
          >
            <Icon size={18} />
            <span>{name}</span>
          </button>
        ))}
        <div className="bottom">
          <button
            disabled={busy}
            onClick={() => run("export")}
            title="Export JSON"
          >
            <Download size={18} />
            <span>Export JSON</span>
          </button>
          <button
            disabled={busy}
            onClick={() => run("open")}
            title="Open franchise"
          >
            <FolderOpen size={18} />
            <span>Open franchise</span>
          </button>
        </div>
      </nav>
      <div className="toolbar">
        <div className="crumb">
          {d.isTestCopy && <b>Test copy</b>}
          {d.slot} <ChevronRight size={14} /> <strong>{page}</strong>
        </div>
        <div className="quick">
          <Search size={16} />
          <input
            ref={input}
            value={q}
            placeholder="Find player    Ctrl K"
            aria-label="Search all players"
            onChange={(e) => set(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") set("");
              if (e.key === "Enter" && found[0]) pick(found[0]);
            }}
          />
          {q.trim() && (
            <section>
              {found.length ? (
                found.map((p) => (
                  <button key={p.offset} onClick={() => pick(p)}>
                    <Avatar p={p} />
                    {p.name}
                    <span>
                      {p.position} · {d.teams[p.team]}
                    </span>
                  </button>
                ))
              ) : (
                <p>No matching players</p>
              )}
            </section>
          )}
        </div>
        <time>{d.overview.simulationDate}</time>
        <button
          className={status === "changed" ? "primary" : "sync"}
          disabled={busy}
          onClick={() => run("refresh")}
          title="Read the current DATA and INDEX again"
        >
          <RefreshCw size={16} />
          {status === "changed"
            ? "Save changed · Reload"
            : status === "unavailable"
              ? "Retry save"
              : "Reload"}
        </button>
      </div>
    </header>
  );
}
export function Photos({ d }: { d: League }) {
  return (
    <main className="work">
      <small>Local library</small>
      <h1>Player photos</h1>
      <section className="guide">
        <h2>Link a portrait folder</h2>
        <p>
          Choose a folder containing PNG or JPEG files. Blue Line reads them
          locally. Keep the folder in place.
        </p>
        <PhotoControls />
        <h2>Match by name or portrait ID</h2>
        <p>
          Use a unique full player name, such as <b>Tim Stutzle.jpg</b>, or the
          numeric portrait ID shown on a profile. Names ignore accents.
          Ambiguous names and disabled portrait IDs are skipped.
        </p>
        <p>
          For a single player, open their profile and choose a photo. That local
          copy takes priority over the linked folder.
        </p>
      </section>
      <Gallery d={d} />
      <h2>Club artwork</h2>
      <div className="clubs">
        {[...new Set(d.overview.season.games.flatMap((g) => g.teams))].map(
          (t) => (
            <div key={t}>
              <Crest team={t} d={d} />
              {d.teams[t]}
            </div>
          ),
        )}
      </div>
      <h2>Roster preview</h2>
      <div className="preview">
        {d.players
          .filter((p) => p.team === d.controlledTeam)
          .map((p) => (
            <div key={p.offset}>
              <Avatar p={p} large />
              <strong>{p.name}</strong>
            </div>
          ))}
      </div>
    </main>
  );
}
type Game = League["overview"]["season"]["games"][number];
export function Results({
  resume,
  d,
  previous,
  status,
  reload,
  busy,
}: {
  d: League;
  resume: (id: string) => void;
  previous?: League;
  status: string;
  reload: () => void;
  busy: boolean;
}) {
  const id = d.controlledTeam;
  const [all, set] = useState(false);
  const [backups, setBackups] = useState<string[]>([]);
  const [saveMessage, tellSave] = useState("");
  const [saving, setSaving] = useState(false);
  const [eligibility, eligible] = useState({ active: false, canApply: false });
  useEffect(() => {
    let active = true;
    const check = () =>
      window.ice
        .slot("availability", d.version)
        .then((r) => {
          if (active) eligible(r);
        })
        .catch(() => {
          if (active) eligible({ active: false, canApply: false });
        });
    check();
    window.addEventListener("blue-export", check);
    return () => {
      active = false;
      window.removeEventListener("blue-export", check);
    };
  }, [d.version, d.slot]);
  async function commitSlot(action: string, job?: string) {
    setSaving(true);
    tellSave(
      action === "list"
        ? "Checking backups…"
        : "Checking save and backup. Keep Blue Line open.",
    );
    try {
      const result = await window.ice.slot(action, d.version, job);
      if (!result) {
        tellSave("Canceled.");
        return;
      }
      if (action === "list") {
        setBackups(result);
        tellSave(
          result.length
            ? "Choose a backup to restore."
            : "No verified backups yet.",
        );
        return;
      }
      tellSave(
        "Verified " +
          d.slot +
          ". Backup " +
          result.backup +
          ". Restart the game and use Franchise → Load.",
      );
      setBackups([]);
      reload();
    } catch (e) {
      tellSave(String(e));
    } finally {
      setSaving(false);
    }
  }
  const [rows, history] = useState<Checkpoint[]>([]);
  const current = rows.find((r) => r.id === d.version);
  const line = current?.line ?? d.version;
  const [, block] = useState(true);
  const [attached, setAttached] = useState(false);
  const [loaded, ready] = useState(false);
  async function refresh() {
    setAttached((await window.ice.trial("attached")) === "attached");
    const entries = await window.ice.history();
    const key = entries.find((r) => r.id === d.version)?.line ?? d.version;
    block(readBoard(key, d.version).some((s) => !s.ready));
    history(entries);
    ready(true);
  }
  useEffect(() => {
    refresh().catch((e) => setTrial(String(e)));
  }, []);
  const [trial, setTrial] = useState("");
  const [running, wait] = useState(false);
  async function action(command: string) {
    wait(true);
    try {
      setTrial(await window.ice.trial(command));
      await refresh();
    } catch (e) {
      setTrial(String(e));
    } finally {
      wait(false);
    }
  }
  const games = d.overview.season.games;
  const same =
    previous &&
    (current
      ? current.parent === previous.version
      : previous.slot === d.slot) &&
    previous.controlledTeam === id &&
    previous.overview.year === d.overview.year &&
    String(previous.overview.simulationDate) <=
      String(d.overview.simulationDate);
  const key = (g: Game) => [g.day, ...g.teams].join("/");
  const pending = new Set(
    same
      ? previous.overview.season.games.filter((g) => !g.result).map(key)
      : [],
  );
  const played = games
    .filter((g) => g.result && (all || (id !== null && g.teams.includes(id))))
    .reverse();
  const fresh = played.filter((g) => pending.has(key(g)));
  return (
    <main className="work">
      <small>Save synchronization</small>
      <h1>Franchise results</h1>
      <section className="guide syncPanel" data-status={status}>
        <div className="flex justify-between items-center">
          <h2>
            {status === "synced"
              ? "Save matches this snapshot"
              : status === "changed"
                ? "A new save is available"
                : status === "unavailable"
                  ? "Save pair unavailable"
                  : "Checking save"}
          </h2>
          <button
            className="primary"
            disabled={busy || saving || running}
            onClick={reload}
          >
            Reload results
          </button>
        </div>
        <p>
          {d.isTestCopy
            ? "Archived progress is read-only. Open your active save to import newer results."
            : "Reload after saving in NHL 27 to compare results."}
        </p>
      </section>
      <div className="tools">
        <h2 className="mr-auto">
          {same ? fresh.length + " new results" : "Completed games"}
        </h2>
        <button onClick={() => set(!all)}>
          {all ? "My team" : "All NHL teams"}
        </button>
      </div>
      <section className="sheet scores" aria-label="Game results">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Away</th>
              <th>Score</th>
              <th>Home</th>
              <th>Finish</th>
              <th>Stage</th>
            </tr>
          </thead>
          <tbody>
            {played.map((g) => (
              <tr
                key={key(g)}
                className={pending.has(key(g)) ? "selected" : ""}
              >
                <td>
                  {g.day} {pending.has(key(g)) && <b>New</b>}
                </td>
                <td className={id === g.teams[1] ? "myClub" : ""}>
                  {d.teams[g.teams[1]]}
                </td>
                <td>
                  <b>
                    {g.result!.away} – {g.result!.home}
                  </b>
                </td>
                <td className={id === g.teams[0] ? "myClub" : ""}>
                  {d.teams[g.teams[0]]}
                </td>
                <td>{g.result!.finish}</td>
                <td>{g.preseason ? "Preseason" : "Regular season"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!played.length && <p>No verified results in this selection.</p>}
      </section>
      {eligibility.active && (
        <section className="guide">
          <h2>Active save · {d.slot}</h2>
          <p>
            Close the game first. Applying the latest verified player export
            replaces only this slot and keeps a dated backup. Local plans and
            trial checkpoints are separate.
          </p>
          <div className="tools">
            <button
              disabled={
                busy ||
                running ||
                saving ||
                status !== "synced" ||
                !eligibility.canApply
              }
              onClick={() => commitSlot("apply")}
            >
              Apply latest export
            </button>
            <button
              disabled={busy || running || saving}
              onClick={() => commitSlot("list")}
            >
              View backups
            </button>
            {backups.map((id) => (
              <button
                key={id}
                disabled={busy || running || saving}
                onClick={() => commitSlot("restore", id)}
              >
                Restore {id} UTC
              </button>
            ))}
          </div>
          <p role="status">
            {saveMessage ||
              (!eligibility.canApply &&
                "Export a reviewed player edit from this slot to enable Apply.")}
          </p>
        </section>
      )}
      <div className="secondaryTools">
        {rows.length > 0 && (
          <details>
            <summary>Saved checkpoints · {rows.length}</summary>{" "}
            {rows.length > 0 && (
              <section className="guide">
                <h2>Save progression</h2>
                <p>
                  Open a verified checkpoint to review an earlier save. Each
                  result keeps its starting save.
                </p>
                {rows.map((r) => (
                  <div className="tools" key={r.id}>
                    <strong>
                      {r.club} · {r.date}
                    </strong>
                    <span>{r.score}</span>
                    <span>
                      {r.slot} · {r.id.slice(0, 8)}{" "}
                      {r.parent
                        ? "from " + r.parent.slice(0, 8)
                        : "starting save"}
                    </span>
                    <button
                      disabled={busy || running || r.id === d.version}
                      onClick={() => resume(r.id)}
                    >
                      {r.id === d.version ? "Current" : "Open checkpoint"}
                    </button>
                  </div>
                ))}
              </section>
            )}
          </details>
        )}
        <details>
          <summary>Roster copies in Faceoff</summary>{" "}
          <section className="guide">
            <h2>Same-day roster edits</h2>
            <p>
              Optional · Opens Faceoff with a separate copy. Edit the roster
              without advancing the date, then choose Save File → Create New
              File and import the changes here.
            </p>
            <div className="tools">
              {[
                ["start", "Open roster copy in Faceoff"],
                ["connection", "Check connection"],
                ["management", "Import same-day edits"],
              ]
                .filter(([cmd]) => cmd === "start" || attached)
                .map(([cmd, label]) => (
                  <button
                    key={cmd}
                    disabled={busy || running || saving}
                    onClick={() => action(cmd)}
                  >
                    {label}
                  </button>
                ))}
            </div>
            {(running || trial) && (
              <div className="notice" role="status">
                {running ? "Checking the roster copy…" : trial}
              </div>
            )}
          </section>
        </details>
        <details>
          <summary>Local GM assignments</summary>{" "}
          {loaded && <Managers d={d} line={line} block={block} />}
        </details>
      </div>
    </main>
  );
}

export function Crest({
  d,
  team,
  art,
}: {
  d: League;
  team: number;
  art?: number;
}) {
  const rev = media((s) => s.rev);
  const [src, set] = useState<string | null>(null);
  const id = art ?? d.artwork?.[team];
  useEffect(() => {
    let alive = true;
    set(null);
    if (id !== undefined)
      window.ice.crest(id).then((v) => {
        if (alive) set(v);
      });
    return () => {
      alive = false;
    };
  }, [id, rev]);
  return src ? <img className="crest" alt="" src={src} /> : null;
}
export function Settings() {
  const [update, setUpdate] =
    useState<Awaited<ReturnType<typeof window.ice.updates>>>();
  useEffect(() => {
    const poll = () => window.ice.updates("status").then(setUpdate);
    poll();
    const handle = setInterval(poll, 1000);
    return () => clearInterval(handle);
  }, []);
  const [paths, set] = useState({ game: "", saves: "", faceoff: "" });
  const [error, warn] = useState("");
  async function change(key?: string) {
    try {
      warn("");
      set(await window.ice.locations(key));
      if (key) window.dispatchEvent(new Event("blue-locations"));
    } catch (e) {
      warn(String(e));
    }
  }
  useEffect(() => {
    change();
  }, []);
  return (
    <section className="guide">
      {update && (
        <>
          <h2>Blue Line {update.current}</h2>
          <p>
            Automatic checks run at startup and every six hours. Private
            releases require a signed-in GitHub CLI or Git for Windows account
            with repository access.
          </p>
          <p>
            {update.info} {update.available && " · " + update.available}{" "}
            {update.info.startsWith("Downloading") && update.percent + "%"}
          </p>
          <div className="tools">
            <button onClick={() => window.ice.updates("check").then(setUpdate)}>
              Check for updates
            </button>
            {update.available && (
              <button
                onClick={() =>
                  window.ice
                    .updates(update.ready ? "install" : "download")
                    .then(setUpdate)
                }
              >
                {update.ready ? "Install and restart" : "Download"}
              </button>
            )}
          </div>
          {update.notes && (
            <details>
              <summary>Release notes</summary>
              <p className="releaseNotes">{update.notes}</p>
            </details>
          )}
        </>
      )}
      <hr className="settingsDivider" /> <h2>Local folders</h2>
      <p>
        Choose the game installation for media and the parent of your BeAGM
        slots. Reopen your save and rescan media after changing folders.
      </p>
      {(["faceoff", "game", "saves"] as const).map((k) => (
        <div key={k} className="tools">
          <button onClick={() => change(k)}>
            Choose{" "}
            {k === "faceoff"
              ? "Faceoff (RC15)"
              : k === "game"
                ? "game"
                : "save"}{" "}
            folder
          </button>
          <code>{paths[k] || "Not set"}</code>
        </div>
      ))}
      <button onClick={() => change("defaults")}>
        Restore Faceoff defaults
      </button>
      <p role="alert">{error}</p>
    </section>
  );
}

type Art = { name: string; id: string; width: number; height: number };
function Gallery({ d }: { d: League }) {
  const rev = media((s) => s.rev);
  const [items, load] = useState<Art[]>([]);
  const [logos, list] = useState<number[]>([]);
  const [image, view] = useState("");
  const [page, turn] = useState(0);
  const [error, warn] = useState("");
  useEffect(() => {
    window.ice
      .gallery()
      .then((v) => load(v as Art[]))
      .catch((e) => warn(String(e)));
    window.ice.gallery("logos").then((v) => list(v as number[]));
  }, [rev]);
  return (
    <section className="guide">
      <h2>Game artwork</h2>
      <div className="tools">
        {items.map((a) => (
          <button
            key={a.name}
            onClick={async () => {
              try {
                view((await window.ice.gallery(a.id)) as string);
              } catch (e) {
                warn(String(e));
              }
            }}
          >
            {a.name} · {a.width} × {a.height}
          </button>
        ))}
      </div>
      {image && (
        <img
          src={image}
          alt="Selected game artwork"
          style={{ maxHeight: 440 }}
        />
      )}
      <p>{error}</p>
      <details>
        <summary>All decoded crests · {logos.length}</summary>
        <div className="clubs">
          {logos.slice(page * 30, page * 30 + 30).map((id) => (
            <div key={id}>
              <Crest d={d} team={-1} art={id} />
              Art {id}
            </div>
          ))}
        </div>
        <button disabled={!page} onClick={() => turn(page - 1)}>
          Previous
        </button>
        <button
          disabled={(page + 1) * 30 >= logos.length}
          onClick={() => turn(page + 1)}
        >
          Next
        </button>
      </details>
    </section>
  );
}
export type Card = {
  slot: string;
  modified: number;
  team?: string;
  record?: string;
  year?: number;
  date?: string;
  games?: number;
  points?: number;
  art?: number;
  state: string;
};
function SlotCrest({ art }: { art: number }) {
  const [src, set] = useState<string | null>(null);
  useEffect(() => {
    window.ice.crest(art).then(set);
  }, [art]);
  return src ? <img className="crest" alt="" src={src} /> : null;
}
export function SlotList({
  open,
  busy,
  active,
}: {
  open: (slot: string) => void;
  busy: boolean;
  active?: string;
}) {
  const [cards, set] = useState<Card[]>([]),
    [msg, tell] = useState(""),
    [query, filter] = useState(""),
    [sort, order] = useState("Recent"),
    [loading, wait] = useState(false);
  async function refresh(key?: string) {
    wait(true);
    tell(key ? "Checking " + key + "…" : "Reading save folder…");
    try {
      set(await window.ice.slots(key));
      tell("");
    } catch (e) {
      tell(String(e));
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    const rescan = () => void refresh();
    rescan();
    window.addEventListener("blue-locations", rescan);
    return () => window.removeEventListener("blue-locations", rescan);
  }, []);
  const rows = cards
    .filter((c) =>
      (c.slot + " " + (c.team ?? ""))
        .toLowerCase()
        .includes(query.toLowerCase()),
    )
    .sort((a, b) =>
      sort === "Recent"
        ? b.modified - a.modified
        : sort === "Team"
          ? (a.team ?? "~").localeCompare(b.team ?? "~")
          : a.slot.localeCompare(b.slot, undefined, { numeric: true }),
    );
  return (
    <section className="guide">
      <h2>Franchise saves</h2>
      <div className="tools">
        <input
          aria-label="Filter franchises"
          placeholder="Team or slot"
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
        <select
          aria-label="Sort franchises"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          {["Recent", "Team", "Slot"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <button disabled={loading || busy} onClick={() => refresh()}>
          Refresh
        </button>
        <button
          onClick={() =>
            window.ice.slots("reveal").catch((e) => tell(String(e)))
          }
        >
          Show folder
        </button>
      </div>
      <p role="status">
        {msg ||
          (!cards.length
            ? "Choose a save folder in Settings."
            : "Inspect a slot to verify it and read franchise details.")}
      </p>
      {rows.length === 0 && cards.length > 0 && !loading && (
        <p>No saves match your filter.</p>
      )}
      <div className="slotRows">
        {rows.map((c) => {
          const unsupported = c.state === "Incomplete or unsupported";
          const n = Number(c.slot.slice(5));
          return (
            <div
              className="saveRow"
              key={c.slot}
              aria-current={active === c.slot ? "true" : undefined}
            >
              <div className="slotIdentity">
                {c.art != null && <SlotCrest art={c.art} />}
                <div>
                  <strong>{c.team || c.slot}</strong>
                  <span>
                    {c.team && c.slot + " · "}
                    {n < 12 ? "Manual" : n <= 14 ? "Autosave" : "Unknown"}
                    {active === c.slot ? " · Current" : ""}
                  </span>
                </div>
              </div>
              <div>
                <strong>{c.date || c.state}</strong>
                <span>
                  {c.record
                    ? [
                        c.record,
                        c.points != null ? c.points + " pts" : "",
                        c.games != null ? c.games + " GP" : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : c.date
                      ? c.state
                      : ""}
                </span>
              </div>
              <time>
                {c.modified
                  ? new Date(c.modified).toLocaleString(undefined, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })
                  : "—"}
              </time>
              <div className="slotActions">
                <button
                  disabled={busy || loading}
                  onClick={() => refresh(c.slot)}
                >
                  Inspect
                </button>
                <button
                  aria-label={"Open " + c.slot}
                  disabled={busy || loading || unsupported}
                  onClick={() => open(c.slot)}
                >
                  Open
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
