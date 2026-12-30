import {
  ArrowLeftRight,
  Bell,
  Building2,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardList,
  FastForward,
  House,
  Inbox as InboxIcon,
  MessageCircle,
  Play,
  Save,
  Search,
  Settings2,
  Telescope,
  Trophy,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { findPlayers } from "./ui/find";
import { Ticker } from "./ui/Ticker";
import { Alerts, Notices } from "./ui/Alerts";
import { engine } from "./engine/registry.mts";
import { briefing } from "./franchise/briefing.mts";
import { clubName, clubOf, longDate, overall } from "./franchise/core.mts";
import { conferenceOf, recordText } from "./franchise/records.mts";
import { blocker, nextUserGame, userGame } from "./franchise/season.mts";
import type { League } from "./franchise/types.mts";
import { MatchCentre } from "./match/MatchCentre";
import { Calendar } from "./pages/Calendar";
import { Coaching } from "./pages/Coaching";
import { Contracts } from "./pages/Contracts";
import { Draft } from "./pages/Draft";
import { FreeAgents } from "./pages/FreeAgents";
import { FrontOffice } from "./pages/FrontOffice";
import { GamePage } from "./pages/GamePage";
import { Home } from "./pages/Home";
import { Inbox } from "./pages/Inbox";
import { LeaguePage } from "./pages/League";
import { Moments } from "./pages/Moments";
import { PreviewPage } from "./pages/Preview";
import { hasNews, Recap } from "./pages/Recap";
import { PlayerPage } from "./pages/PlayerPage";
import { Roster } from "./pages/Roster";
import { SettingsPage } from "./pages/SettingsPage";
import { Statistics } from "./pages/Statistics";
import { Trades } from "./pages/Trades";
import { Social } from "./pages/Social";
import { Start } from "./pages/Start";
import { rowOf } from "./pages/text";
import { Badge } from "./ui/PlayerCard";
import { Crest, Rating } from "./ui/parts";
import {
  askFirst,
  back,
  closeMatch,
  fail,
  finishGame,
  go,
  type Page,
  halt,
  moveOn,
  openPlayer,
  saveNow,
  useFranchise,
  watchGame,
} from "./ui/store";

const icons = {
  Home: House,
  Inbox: InboxIcon,
  Social: MessageCircle,
  Calendar: CalendarDays,
  Roster: Users,
  Coaching: ClipboardList,
  Contracts: Wallet,
  Trades: ArrowLeftRight,
  "Free agents": UserPlus,
  Draft: Telescope,
  League: Trophy,
  Statistics: ChartNoAxesCombined,
  "Front office": Building2,
  Settings: Settings2,
};
/** The pages by what the user comes to do. A line separates the groups. */
const groups: Page[][] = [
  ["Home", "Inbox", "Social", "Calendar"],
  ["Roster", "Coaching", "Contracts"],
  ["Trades", "Free agents", "Draft"],
  ["League", "Statistics"],
  ["Front office", "Settings"],
];
const views = {
  Home,
  Inbox,
  Social,
  Calendar,
  Roster,
  Coaching,
  Contracts,
  Trades,
  "Free agents": FreeAgents,
  Draft,
  League: LeaguePage,
  Statistics,
  "Front office": FrontOffice,
  Settings: SettingsPage,
};

export function App() {
  const {
    league: l,
    page,
    player,
    game,
    error,
    note,
    ask,
    open,
    busy,
    trail,
    recap,
    moment,
  } = useFranchise();
  const club = l ? clubOf(l, l.user) : null;
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty("--club-accent", club?.trim ?? "#d6d6da");
    root.setProperty("--club-field", club?.field ?? "#38383c");
  }, [club?.trim, club?.field]);
  // The colours of the room follow the part of the season.
  useEffect(() => {
    document.documentElement.dataset.phase = l?.phase ?? "";
    document.documentElement.dataset.match = open ? "yes" : "";
  }, [l?.phase, !!open]);
  // A good message leaves by itself. An error stays until it is read.
  useEffect(() => {
    if (!note || error) return;
    const t = setTimeout(() => useFranchise.setState({ note: "" }), 6000);
    return () => clearTimeout(t);
  }, [note, error]);
  const View = views[page];
  const seen = l && game ? l.schedule.find((g) => g.id === game) : undefined;
  const recapped = !!recap && !trail.length && hasNews(recap);
  const watching = open && !open.match.over && !!open.game;
  const exit = () => {
    if (!watching) return closeMatch();
    // The game waits, so it cannot end behind the question.
    open.match.play(false);
    askFirst({
      text: "Leave this game? The result is not recorded, and it starts again next time.",
      yes: "Leave",
      run: closeMatch,
    });
  };
  return (
    <>
      {l && !open && (
        <button
          className="fx-skip"
          onClick={() => {
            const main = document.querySelector<HTMLElement>(".fx-body main, .fx-body section");
            main?.setAttribute("tabindex", "-1");
            main?.focus();
          }}
        >
          Skip to the page
        </button>
      )}
      <Bar l={l} locked={!!open} onLeave={exit} />
      {l && !open && !busy && <Alerts l={l} />}
      {l && !open && !moment && <Ticker l={l} busy={!!busy} />}
      {ask && (
        <div className="fx-message" role="alertdialog" aria-label={ask.text}>
          <span>{ask.text}</span>
          <button
            onClick={() => {
              useFranchise.setState({ ask: null });
              void Promise.resolve(ask.run()).catch(fail);
            }}
          >
            {ask.yes}
          </button>
          <button autoFocus onClick={() => useFranchise.setState({ ask: null })}>
            Cancel
          </button>
        </div>
      )}
      {(error || note) && (
        <div
          className="fx-message"
          role={error ? "alert" : "status"}
          data-error={!!error || undefined}
        >
          <span>{error || note}</span>
          <button onClick={() => useFranchise.setState({ error: "", note: "" })}>Dismiss</button>
        </div>
      )}
      {open ? (
        <MatchCentre
          key={open.match.setup.matchId + open.title}
          match={open.match}
          title={open.title}
          side={open.side}
          onBack={exit}
          onFinish={open.game ? () => void finishGame() : undefined}
        />
      ) : !l ? (
        <Start />
      ) : (
        <div inert={busy ? true : undefined} data-busy={!!busy || undefined} className="fx-body">
          {moment ? (
            <Moments l={l} m={moment} />
          ) : player && l.players[player] ? (
            <PlayerPage key={player} l={l} p={l.players[player]} />
          ) : (
            seen &&
            (seen.result ? (
              <GamePage key={seen.id} l={l} game={seen} />
            ) : (
              <PreviewPage key={seen.id} l={l} game={seen} />
            ))
          )}
          {/* The page stays open under a player or game, so Back finds its filters and lists. */}
          <div className="fx-under" hidden={!!moment || !!(player && l.players[player]) || !!seen}>
            {trail.length > 0 && (
              <div className="fx-return">
                <button onClick={back}>Back to {placeOf(l, trail.at(-1)!)}</button>
              </div>
            )}
            {/* Kept under a player or page opened from it, so Back finds it. */}
            {recapped && <Recap key={recap.games[0]?.id ?? recap.to} l={l} r={recap} />}
            <div className="fx-under" hidden={recapped}>
              <View l={l} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
/** What Back leads to: a player, a game or a page */
const placeOf = (l: League, to: ReturnType<typeof useFranchise.getState>["trail"][number]) =>
  to.player && l.players[to.player] ? l.players[to.player].name : to.game ? "the game" : to.page;
const nth = (n: number) =>
  n + (n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th"));
function Bar({ l, locked, onLeave }: { l: League | null; locked: boolean; onLeave: () => void }) {
  const { page, player, game, busy, open } = useFranchise();
  // A replay may come from another engine than the one new games use.
  const info = open?.match.engine ?? engine().info;
  const row = l && rowOf(l, l.user);
  const club = l && clubOf(l, l.user);
  const unread = useMemo(() => l?.news.filter((n) => !n.read).length ?? 0, [l?.news]);
  const week = useMemo(() => (l ? briefing(l) : null), [l]);
  const decisions = week ? week.items.length + week.more : 0;
  const place = useMemo(
    () =>
      l && club && row?.gp
        ? conferenceOf(l, club.conference).findIndex((r) => r.clubId === l.user) + 1
        : 0,
    [l],
  );
  return (
    <header className="management">
      {l && (
        <nav aria-label="Main">
          {groups.map((group) => (
            <div key={group[0]} style={{ "--n": group.length } as CSSProperties}>
              {group.map((name) => {
                const Icon = icons[name];
                const count = name === "Inbox" ? unread : 0;
                return (
                  <button
                    key={name}
                    title={count ? `${name}, ${count} unread` : name}
                    aria-label={name}
                    aria-current={!locked && page === name && !player && !game ? "page" : undefined}
                    data-inside={(!locked && page === name) || undefined}
                    disabled={!!busy}
                    onClick={() => {
                      if (locked) onLeave();
                      if (!useFranchise.getState().open) go(name);
                    }}
                  >
                    <Icon size={20} aria-hidden="true" />
                    <span>{name}</span>
                    {count > 0 && <i aria-hidden="true">{count > 99 ? "99+" : count}</i>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      )}
      {l && club && row && !locked && (
        <div className="toolbar">
          <div className="club-wire" aria-label="Your club">
            <Crest club={club} size={48} />
            <div>
              <strong>{clubName(club)}</strong>
              <span>
                <b>{recordText(row)}</b> {row.pts} points
                {place > 0 && `, ${nth(place)} in the ${club.conference}`}
              </span>
            </div>
          </div>
          <div className="crumb" data-busy={!!busy || undefined}>
            <time dateTime={l.date}>{longDate(busy && /^\d/.test(busy) ? busy : l.date)}</time>
            <span>{l.phase}</span>
          </div>
          {info.preview && <Preview />}
          <Finder l={l} />
          <Notices l={l} decisions={decisions} icon={<Bell size={18} aria-hidden="true" />} />
          <button className="fx-save" disabled={!!busy} onClick={saveNow} title="Save this career">
            <Save size={16} aria-hidden="true" /> Save
          </button>
          <Advance l={l} />
        </div>
      )}
      {(!l || locked) && info.preview && (
        <div className="toolbar">
          <Preview />
        </div>
      )}
    </header>
  );
}
const Preview = () => (
  <span
    className="fx-preview"
    title="This runs on the preview engine, a stand-in for the live engine. Its results and statistics are not validated."
  >
    Preview engine: results are not validated
  </span>
);
function Finder({ l }: { l: League }) {
  const [q, set] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const found = q.trim() ? findPlayers(l, q) : [];
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.key.toLowerCase() !== "k") return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const choose = (id: string) => {
    openPlayer(id);
    set("");
  };
  return (
    <div className="quick">
      <Search size={16} />
      <input
        ref={input}
        value={q}
        placeholder="Find a player"
        aria-label="Find a player"
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") set("");
          if (e.key === "Enter" && found[0]) choose(found[0].id);
        }}
      />
      {!q && <kbd>Ctrl K</kbd>}
      {q.trim() && (
        <section>
          {found.length ? (
            found.map((p) => (
              <button key={p.id} onClick={() => choose(p.id)}>
                <Badge l={l} p={p} />
                <strong>{p.name}</strong>
                <span>
                  {p.position},{" "}
                  {p.clubId
                    ? clubName(clubOf(l, p.clubId))
                    : p.status === "pool"
                      ? `${l.season + 1} draft`
                      : "no club"}
                </span>
                {p.status !== "pool" && <Rating v={overall(p)} />}
              </button>
            ))
          ) : (
            <p>No matching players</p>
          )}
        </section>
      )}
    </div>
  );
}
function Advance({ l }: { l: League }) {
  const busy = useFranchise((s) => s.busy);
  const calendar = useRef<HTMLSelectElement>(null);
  const returnToCalendar = useRef(false);
  // Stop replaces the picker during simulation. Leave lottery and recap focus alone.
  useEffect(() => {
    if (busy || !returnToCalendar.current) return;
    returnToCalendar.current = false;
    if (document.activeElement === document.body && !calendar.current?.disabled)
      calendar.current?.focus({ preventScroll: true });
  }, [busy, l]);
  const stop = blocker(l),
    today = userGame(l),
    next = nextUserGame(l),
    // Over a week or more the assistant looks after the roster before each game.
    long = stop && (stop.page !== "Roster" || !!l.assistant?.off);
  if (busy)
    return (
      <div className="fx-advance">
        <span className="fx-advance-next">Simulating</span>
        <button className="primary" data-running onClick={halt}>
          Stop
        </button>
      </div>
    );
  return (
    <div className="fx-advance" title={stop?.text}>
      {next && (
        <span className="fx-advance-next">
          {today ? "Tonight" : "Next"}
          <Crest club={clubOf(l, next.home === l.user ? next.away : next.home)} size={30} />
        </span>
      )}
      {stop ? (
        <button className="primary" onClick={() => go(stop.page as Page)}>
          Open {stop.page}
        </button>
      ) : today ? (
        <button className="primary" onClick={() => void watchGame(today)}>
          <Play size={18} aria-hidden="true" /> Watch game
        </button>
      ) : (
        <button className="primary" onClick={() => void moveOn("game")}>
          <FastForward size={18} aria-hidden="true" />{" "}
          {l.phase === "Regular season" || l.phase === "Playoffs" ? "Next game" : "Continue"}
        </button>
      )}
      <select
        ref={calendar}
        aria-label="Advance the calendar"
        value=""
        disabled={!!long}
        onChange={(e) => {
          returnToCalendar.current = e.currentTarget.matches(":focus-visible");
          void moveOn(e.target.value as "day");
        }}
      >
        <option value="">Advance</option>
        <option value="day" disabled={!!stop}>
          {today ? "Simulate today" : "One day"}
        </option>
        <option value="week">One week</option>
        <option value="month">One month</option>
        <option value="phase">To the end of this phase</option>
      </select>
    </div>
  );
}
