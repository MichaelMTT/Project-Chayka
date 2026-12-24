import {
  CalendarDays,
  ChartNoAxesCombined,
  Database,
  Handshake,
  LayoutDashboard,
  PencilRuler,
  RefreshCw,
  Search,
  Settings2,
  Users,
  Wallet,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { matches } from "../models/format";
import { accentFor, clubNamed } from "../models/nhlClubs.mjs";
import { useClubView } from "../state/clubView";
import { clearPortraits, loadCrest, refreshMedia, useMediaRevision } from "../state/mediaCache";
import type { League, Player } from "../types";
import { Avatar, Crest } from "./Artwork";

export const tabs = [
  ["Overview", LayoutDashboard],
  ["Roster", Users],
  ["Contracts", Wallet],
  ["Front office", Handshake],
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
  run: (a: "refresh") => void;
  busy: boolean;
  status: string;
};

export function Shell({ d, page, navigate, open, run, busy, status }: Props) {
  const { level, selectLevel } = useClubView();
  const activeTeam = level === "NHL" ? d.controlledTeam : d.overview.affiliate;
  const clubRecord = d.overview.season.records.find(row => row.team === activeTeam);
  const today = d.overview.simulationDate && new Date(d.overview.simulationDate + "T12:00:00Z")
    .toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const [library, tell] = useState("");
  const rev = useMediaRevision((s) => s.rev);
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
        // Images already on screen stay valid when the scan found nothing new.
        if (result && result !== "Game artwork up to date") refreshMedia();
      } catch {
        if (live && serial === job)
          tell("Artwork unavailable. Retry in Settings.");
      } finally {
        if (job === serial) window.clearInterval(timer);
      }
    }
    function relocate() {
      refreshMedia();
      void index();
    }
    void index();
    window.addEventListener("blue-locations", relocate);
    return () => {
      live = false;
      window.clearInterval(timer);
      window.removeEventListener("blue-locations", relocate);
    };
  }, [d.version]);
  // Linked photo folders match by unique name, which can differ between franchises.
  useEffect(() => clearPortraits, [d.slot]);
  useEffect(() => {
    const team = d.controlledTeam;
    const art = team === null ? undefined : d.artwork?.[team];
    let live = true;
    const club = team === null ? undefined : clubNamed(d.teams[team]);
    if (club) {
      document.documentElement.style.setProperty("--club-accent", accentFor(club, "#000000"));
      document.documentElement.style.setProperty("--club-field", club.field);
    }
    // Custom clubs have no listed color, so sample their crest.
    else if (art != null)
      loadCrest(art)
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
      document.documentElement.style.removeProperty("--club-field");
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
      <nav aria-label="Franchise navigation">
        <div className="brand">
          <i />
          Blue Line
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
      </nav>
      <div className="toolbar">
        {activeTeam != null && <div className="club-wire" aria-label="Current club">
          <Crest d={d} team={activeTeam} /><strong>{d.teams[activeTeam]}</strong>
          {clubRecord && <><span>{clubRecord.wins}–{clubRecord.losses}–{clubRecord.otl}</span><b>{clubRecord.points} PTS</b></>}
        </div>}
        <div className="club-switch" role="group" aria-label="Club level">
          {(["NHL", "AHL"] as const).map((club) => <button key={club} aria-pressed={level === club}
            title={d.teams[(club === "NHL" ? d.controlledTeam : d.overview.affiliate) ?? -1]} onClick={() => selectLevel(club)}>{club}</button>)}
        </div>
        <div className="crumb">
          {today && <time dateTime={d.overview.simulationDate!}>{today}</time>}
          <span>{d.slot}{d.isTestCopy && ", test copy"}</span>
          <button
            className={status === "changed" ? "primary" : "sync"}
            disabled={busy}
            onClick={() => run("refresh")}
            title="Read the save again"
            aria-label={status === "synced" || status === "checking" ? "Reload save" : undefined}
          >
            <RefreshCw size={15} />
            {status === "changed" ? "Save changed, reload" : status === "unavailable" ? "Retry save" : null}
          </button>
          {library && <small role="status" title={library} data-problem={library.startsWith("Artwork unavailable")}>{library}</small>}
        </div>
        <div className="quick">
          <Search size={16} />
          <input
            ref={input}
            value={q}
            placeholder="Find a player"
            aria-label="Search all players"
            onChange={(e) => set(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") set("");
              if (e.key === "Enter" && found[0]) pick(found[0]);
            }}
          />
          {!q && <kbd>Ctrl K</kbd>}
          {q.trim() && (
            <section>
              {found.length ? (
                found.map((p) => (
                  <button key={p.offset} onClick={() => pick(p)}>
                    <Avatar p={p} />
                    {p.name}
                    <span>
                      {p.position}, {d.teams[p.team]}
                    </span>
                  </button>
                ))
              ) : (
                <p>No matching players</p>
              )}
            </section>
          )}
        </div>
      </div>
    </header>
  );
}
