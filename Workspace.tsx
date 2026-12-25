import { outcome } from "./feedback.mjs";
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
import { useClubView } from "./clubView";
import { useTablePages, WorkspaceDialog } from "./WorkspacePanels";

export function Avatar({ p, large = false }: { p: Player; large?: boolean }) {
  const rev = media((s) => s.rev);
  const [loaded, set] = useState<{ player: Player; rev: number; url: string | null }>();
  const src = loaded?.player === p && loaded.rev === rev ? loaded.url : null;
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    set(undefined);
    let valid = true;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      window.ice
        .photos("get", p.offset, { playerId: p.playerId, version: "", png: "" })
        .then((url) => {
          if (valid) set({ player: p, rev, url });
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
function PortraitStudio({
  p,
  version,
  report,
}: {
  p: Player;
  version: string;
  report: (s: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    input = useRef<HTMLInputElement>(null);
  const [photo, show] = useState<ImageBitmap>(),
    [zoom, scale] = useState(1),
    [x, pan] = useState(50),
    [y, tilt] = useState(50),
    [busy, wait] = useState(false);
  useEffect(() => () => photo?.close(), [photo]);
  useEffect(() => {
    if (!photo) return;
    const ctx = canvas.current!.getContext("2d")!;
    const ratio = Math.max(512 / photo.width, 340 / photo.height) * zoom;
    const width = photo.width * ratio,
      height = photo.height * ratio;
    ctx.clearRect(0, 0, 512, 340);
    ctx.drawImage(
      photo,
      ((512 - width) * x) / 100,
      ((340 - height) * y) / 100,
      width,
      height,
    );
  }, [photo, zoom, x, y]);
  async function preview(file?: File) {
    if (!file || busy) return;
    report("");
    wait(true);
    try {
      if (
        !/^image\/(jpeg|png|webp)$/.test(file.type) ||
        file.size > 12 * 1024 * 1024
      )
        throw Error("Choose a PNG, JPEG or WebP image up to 12 MB.");
      const bitmap = await createImageBitmap(file);
      if (bitmap.width * bitmap.height > 40000000) {
        bitmap.close();
        throw Error("Choose an image below 40 megapixels.");
      }
      scale(1);
      pan(50);
      tilt(50);
      show(bitmap);
    } catch (e) {
      report(e instanceof Error ? e.message : "Could not open this image.");
    } finally {
      wait(false);
    }
  }
  async function save() {
    wait(true);
    try {
      const result = await window.ice.photos("upload", p.offset, {
        playerId: p.playerId,
        version,
        png: canvas.current!.toDataURL("image/png"),
      });
      if (!result) throw Error("Reopen the player and try again.");
      media.setState((s) => ({ rev: s.rev + 1 }));
      report(result);
      show(undefined);
    } catch (e) {
      report(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div
      className="portraitStudio"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void preview(e.dataTransfer.files[0]);
      }}
    >
      <input
        ref={input}
        hidden
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          void preview(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <button disabled={busy} onClick={() => input.current?.click()}>
        <Camera size={15} /> Choose photo
      </button>
      <span> or drop an image · Blue Line only</span>
      {photo && (
        <fieldset disabled={busy}>
          <legend>Preview portrait</legend>
          <canvas
            width={512}
            height={340}
            ref={canvas}
            aria-label="Cropped portrait preview"
          />
          <label>
            Zoom
            <input
              type="range"
              min="1"
              max="4"
              step=".05"
              value={zoom}
              onChange={(e) => scale(+e.target.value)}
            />
          </label>
          <label>
            Horizontal
            <input
              type="range"
              value={x}
              onChange={(e) => pan(+e.target.value)}
            />
          </label>
          <label>
            Vertical
            <input
              type="range"
              value={y}
              onChange={(e) => tilt(+e.target.value)}
            />
          </label>
          <button className="primary" onClick={save}>
            Save portrait
          </button>
          <button onClick={() => show(undefined)}>Cancel</button>
        </fieldset>
      )}
    </div>
  );
}
export function PhotoControls({
  p,
  version,
}: {
  p?: Player;
  version?: string;
}) {
  const [msg, set] = useState("");
  const rev = media((s) => s.rev);
  const [source, identify] = useState("");
  useEffect(() => {
    identify("");
    if (!p || !version) return;
    let active = true;
    window.ice
      .photos("source", p.offset, { playerId: p.playerId, version, png: "" })
      .then((label) => { if (active) identify(label || "Unavailable"); })
      .catch(() => { if (active) identify("Unavailable"); });
    return () => { active = false; };
  }, [p, version, rev]);
  async function change(action: string) {
    try {
      if (action === "game") set("Reading local game portraits...");
      const result = await window.ice.photos(action, p?.offset,
        p && version ? { playerId: p.playerId, version, png: "" } : undefined,
      );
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
          <span role="status">Active source · {source || "Checking…"}</span>
          <small>Custom portraits and resets apply across franchises for this player.</small>
          <PortraitStudio key={version + "." + p.offset} p={p} version={version!} report={set} />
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
  ["Contracts", Wallet],
  ["League", Database],
  ["Statistics", ChartNoAxesCombined],
  ["Results", CalendarDays],
  ["Online", Users],
  ["Studio", PencilRuler],
  ["Settings", Settings2],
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
  const { level, selectLevel } = useClubView();
  const [library, tell] = useState("");
  const rev = media((s) => s.rev);
  useEffect(() => {
    let live = true,
      timer: number | undefined,
      serial = 0;
    async function index() {
      const job = ++serial;
      window.clearInterval(timer);
      timer = window.setInterval(
        () =>
          window.ice
            .photos("phase")
            .then((s) => {
              if (live && serial === job && s) tell(s);
            })
            .catch(() => {}),
        800,
      );
      try {
        const result = await window.ice.photos("auto");
        if (!live || job !== serial) return;
        tell("");
        if (result) media.setState((s) => ({ rev: s.rev + 1 }));
      } catch {
        if (live && serial === job)
          tell("Artwork unavailable · Retry in Settings");
      } finally {
        if (job === serial) window.clearInterval(timer);
      }
    }
    void index();
    window.addEventListener("blue-locations", index);
    return () => {
      live = false;
      window.clearInterval(timer);
      window.removeEventListener("blue-locations", index);
    };
  }, [d.version]);
  useEffect(() => {
    const team = d.controlledTeam;
    const art = team === null ? undefined : d.artwork?.[team];
    let live = true;
    if (art != null)
      window.ice
        .crest(art)
        .then((url) => {
          if (!live || !url) return;
          const image = new Image();
          image.onload = () => {
            if (!live) return;
            const canvas = document.createElement("canvas");
            canvas.width = canvas.height = 32;
            const ctx = canvas.getContext("2d")!;
            ctx.drawImage(image, 0, 0, 32, 32);
            const data = ctx.getImageData(0, 0, 32, 32).data;
            const bins = new Map<number, number>();
            for (let i = 0; i < data.length; i += 4) {
              const [r, g, b, a] = data.slice(i, i + 4);
              if (a < 190 || Math.max(r, g, b) - Math.min(r, g, b) < 48)
                continue;
              const hue =
                Math.round(
                  ((Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b) * 180) /
                    Math.PI +
                    360) /
                    15,
                ) % 24;
              bins.set(hue, (bins.get(hue) || 0) + 1);
            }
            const hue = [...bins].sort((a, b) => b[1] - a[1])[0]?.[0];
            if (hue != null)
              document.documentElement.style.setProperty(
                "--club-accent",
                "hsl(" + hue * 15 + " 85% 74%)",
              );
          };
          image.src = url;
        })
        .catch(() => tell("Club crest unavailable"));
    return () => {
      live = false;
      document.documentElement.style.removeProperty("--club-accent");
    };
  }, [d, rev]);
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
            className={name === "Contracts" ? "nav-subitem" : undefined}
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
          <button disabled={busy} onClick={() => navigate("Career mode")} title="Standalone career mode">
            <CalendarDays size={18} />
            <span>Career mode</span>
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
        <div className="club-switch" role="group" aria-label="Roster and lineup league">
          {(["NHL", "AHL"] as const).map((club) => {
            const team = club === "NHL" ? d.controlledTeam : d.overview.affiliate;
            return <button key={club} aria-pressed={level === club} onClick={() => selectLevel(club)}>
              {team != null && <Crest d={d} team={team} />}{club}
            </button>;
          })}
        </div>
        {library ? (
          <small role="status">{library}</small>
        ) : (
          <time>{d.overview.simulationDate}</time>
        )}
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
  const [selectedGame, selectGame] = useState<Game>();
  const resultPage = useTablePages(played, String(all));
  if (selectedGame?.result) {
    const { result, teams, day, preseason } = selectedGame;
    return <main className="work viewport-workspace">
      <div className="expanded-heading"><button onClick={() => selectGame(undefined)}>← Back to results</button><h1>Game summary</h1></div>
      <p>{day} · {preseason ? "Preseason" : "Regular season"} · Final {result.finish}</p>
      <div className="game-scoreboard">
        {[1, 0].map((side) => <div key={side}>
          <Crest d={d} team={teams[side]} /><small>{side ? "Away" : "Home"}</small>
          <h2>{d.teams[teams[side]]}</h2><strong>{side ? result.away : result.home}</strong>
        </div>)}
      </div>
      <p>Period scoring, shots and player totals are unavailable for this game in the current save reader.</p>
    </main>;
  }
  const syncBanner = (
    <>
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
    </>
  );
  const resultTable = (
      <section className="sheet scores viewport-sheet" ref={resultPage.sheet} aria-label="Game results">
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
            {resultPage.rows.map((g) => (
              <tr
                key={key(g)}
                data-outcome={outcome(g, id)}
              >
                <td>
                  {g.day} {pending.has(key(g)) && <b>New</b>}
                </td>
                <td className={id === g.teams[1] ? "myClub" : ""}>
                  <Crest d={d} team={g.teams[1]} />{" "}
                  {d.teams[g.teams[1]]}
                </td>
                <td>
                  <button aria-label={`Box score · ${d.teams[g.teams[1]]} at ${d.teams[g.teams[0]]} · ${g.day}`} onClick={() => selectGame(g)}>
                    {({ win: "W ", loss: "L ", tie: "T ", pending: "" })[outcome(g, id)]}
                    {g.result!.away} – {g.result!.home}
                  </button>
                </td>
                <td className={id === g.teams[0] ? "myClub" : ""}>
                  <Crest d={d} team={g.teams[0]} />{" "}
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
  );
  return (
    <main className="work viewport-workspace results-workspace">
      {syncBanner}
      <div className="tools secondaryTools">
      {eligibility.active && (
        <WorkspaceDialog label="Active save and backups"><section className="guide">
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
        </section></WorkspaceDialog>
      )}
        {rows.length > 0 && (
          <WorkspaceDialog label={`Saved checkpoints · ${rows.length}`}>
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
          </WorkspaceDialog>
        )}
        <WorkspaceDialog label="Roster copies in Faceoff">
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
        </WorkspaceDialog>
        <WorkspaceDialog label="Local GM assignments">
          {loaded && <Managers d={d} line={line} block={block} />}
        </WorkspaceDialog>
      </div>
      {resultTable}
      {resultPage.pager}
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
export function Settings({ franchiseSlots, d }: { franchiseSlots?: React.ReactNode; d?: League }) {
  const [editMode, setEditMode] = useState(() => sessionStorage.getItem("blue-edit-mode") === "on");
  const [confirmEdit, setConfirmEdit] = useState(false);
  function changeEditMode(enabled: boolean) {
    if (enabled) sessionStorage.setItem("blue-edit-mode", "on");
    else sessionStorage.removeItem("blue-edit-mode");
    setEditMode(enabled);
    setConfirmEdit(false);
  }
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
    <main className="work viewport-workspace settings-workspace">
      <h1>Settings</h1>
      {franchiseSlots && <WorkspaceDialog label="Franchise saves">{franchiseSlots}</WorkspaceDialog>}
      {d && <WorkspaceDialog label="Artwork sources"><PhotoControls /><Gallery d={d} /></WorkspaceDialog>}
      <div className="settings-layout">
      <section className="settings-group">
      <h2>Edit mode</h2>
      <p>{editMode ? "Player editing is enabled for this session." : "Player profiles open in view mode."}</p>
      {editMode ? <button onClick={() => changeEditMode(false)}>Exit edit mode</button> : confirmEdit ?
        <div className="tools"><button onClick={() => changeEditMode(true)}>Confirm edit mode</button><button onClick={() => setConfirmEdit(false)}>Cancel</button></div> :
        <button onClick={() => setConfirmEdit(true)}>Enter edit mode</button>}
      </section>
      {update && <section className="settings-group">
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
            <WorkspaceDialog label="Release notes">
              <p className="releaseNotes">{update.notes}</p>
            </WorkspaceDialog>
          )}
        </>
      </section>}
      <section className="settings-group settings-folders"><h2>Local folders</h2>
      <p>
        Choose the game installation for media and the parent of your BeAGM
        slots. Artwork is indexed when you open a franchise. Use Artwork sources to
        refresh it manually.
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
      </div>
    </main>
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
      const result = await window.ice.slots(key);
      set(result);
      if (!key && !active) {
        const newest = result
          .filter((c) => c.modified > 0 && c.state === "Unverified")
          .sort((a, b) => b.modified - a.modified)[0];
        if (
          newest &&
          !result.some(
            (c) =>
              c.modified > newest.modified && c.state.startsWith("Verified"),
          )
        ) {
          tell("Reading the latest franchise…");
          set(await window.ice.slots(newest.slot));
        }
      }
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
  const latest = cards
    .filter(
      (c) =>
        c.modified > 0 &&
        c.state !== "Incomplete or unsupported" &&
        c.state !== "Check slot metadata",
    )
    .sort((a, b) => b.modified - a.modified)[0];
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
      {latest && !active && (
        <button
          className="primary resumeSlot"
          disabled={busy || loading}
          onClick={() => open(latest.slot)}
        >
          Open latest · {latest.team || latest.slot}{" "}
          {Number(latest.slot.slice(5)) >= 12 ? "(autosave)" : ""}
        </button>
      )}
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
            : "Inspect a save to show team details. Opening a save leaves the original untouched.")}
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
                    {c.year ? c.year + " · " : ""}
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
                        "Regular season " + c.record,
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
