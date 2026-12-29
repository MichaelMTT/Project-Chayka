import {
  ArrowLeftRight,
  Banknote,
  CalendarDays,
  ChartNoAxesCombined,
  FastForward,
  Handshake,
  House,
  Inbox as InboxIcon,
  ListOrdered,
  Search,
  Settings2,
  Telescope,
  Trophy,
  UserCog,
  Users,
  Wallet,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { findPlayers } from "./ui/find";
import { engine } from "./engine/registry.mts";
import { clubName, clubOf, longDate } from "./franchise/core.mts";
import { recordText } from "./franchise/records.mts";
import { blocker, userGame } from "./franchise/season.mts";
import type { League } from "./franchise/types.mts";
import { MatchCentre } from "./match/MatchCentre";
import { Analytics } from "./pages/Analytics";
import { Calendar } from "./pages/Calendar";
import { Contracts } from "./pages/Contracts";
import { Draft } from "./pages/Draft";
import { Finances } from "./pages/Finances";
import { GamePage } from "./pages/GamePage";
import { Home } from "./pages/Home";
import { Inbox } from "./pages/Inbox";
import { LeaguePage } from "./pages/League";
import { Owner } from "./pages/Owner";
import { PreviewPage } from "./pages/Preview";
import { hasNews, Recap } from "./pages/Recap";
import { PlayerPage } from "./pages/PlayerPage";
import { Roster } from "./pages/Roster";
import { Scouting } from "./pages/Scouting";
import { SettingsPage } from "./pages/SettingsPage";
import { StaffPage } from "./pages/StaffPage";
import { Start } from "./pages/Start";
import { Transactions } from "./pages/Transactions";
import { rowOf } from "./pages/text";
import { Crest } from "./ui/parts";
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
  pages,
  saveNow,
  useFranchise,
  watchGame,
} from "./ui/store";

const icons = {
  Home: House,
  Inbox: InboxIcon,
  Calendar: CalendarDays,
  Roster: Users,
  Contracts: Wallet,
  Transactions: ArrowLeftRight,
  Scouting: Telescope,
  Draft: ListOrdered,
  League: Trophy,
  Analytics: ChartNoAxesCombined,
  Staff: UserCog,
  Finances: Banknote,
  Owner: Handshake,
  Settings: Settings2,
};
const views = {
  Home,
  Inbox,
  Calendar,
  Roster,
  Contracts,
  Transactions,
  Scouting,
  Draft,
  League: LeaguePage,
  Analytics,
  Staff: StaffPage,
  Finances,
  Owner,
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
  } = useFranchise();
  const club = l ? clubOf(l, l.user) : null;
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty("--club-accent", club?.trim ?? "#d6d6da");
    root.setProperty("--club-field", club?.field ?? "#38383c");
  }, [club?.trim, club?.field]);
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
      <Bar l={l} locked={!!open} onLeave={exit} />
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
          {player && l.players[player] ? (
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
          <div className="fx-under" hidden={!!(player && l.players[player]) || !!seen}>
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
function Bar({ l, locked, onLeave }: { l: League | null; locked: boolean; onLeave: () => void }) {
  const { page, player, game, busy, open } = useFranchise();
  // A replay may come from another engine than the one new games use.
  const info = open?.match.engine ?? engine().info;
  const row = l && rowOf(l, l.user);
  const club = l && clubOf(l, l.user);
  return (
    <header className="management">
      <nav aria-label="Main">
        <div className="brand">
          <i />
          Project Chayka
        </div>
        {l &&
          pages.map((name) => {
            const Icon = icons[name];
            return (
              <button
                key={name}
                title={name}
                aria-label={name}
                aria-current={!locked && page === name && !player && !game ? "page" : undefined}
                disabled={!!busy}
                onClick={() => {
                  if (locked) onLeave();
                  if (!useFranchise.getState().open) go(name);
                }}
              >
                <Icon size={18} />
                <span>{name}</span>
              </button>
            );
          })}
      </nav>
      {l && club && row && !locked && (
        <div className="toolbar">
          <div className="club-wire" aria-label="Your club">
            <Crest club={club} size={28} />
            <strong>{clubName(club)}</strong>
            <span>{recordText(row)}</span>
            <b>{row.pts} PTS</b>
          </div>
          <div className="crumb">
            <time dateTime={l.date}>{longDate(busy && /^\d/.test(busy) ? busy : l.date)}</time>
            <span>{l.phase}</span>
            {info.preview && <Preview />}
          </div>
          <Finder l={l} />
          <button disabled={!!busy} onClick={saveNow} title="Save this career">
            Save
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
                {p.name}
                <span>
                  {p.position},{" "}
                  {p.clubId
                    ? clubOf(l, p.clubId).short
                    : p.status === "pool"
                      ? `${l.season + 1} draft`
                      : "no club"}
                </span>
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
    // Over a week or more the assistant looks after the roster before each game.
    long = stop && (stop.page !== "Roster" || !!l.assistant?.off);
  if (busy)
    return (
      <div className="fx-advance">
        <button className="primary" onClick={halt}>
          Stop
        </button>
      </div>
    );
  return (
    <div className="fx-advance" title={stop?.text}>
      {stop ? (
        <button className="primary" onClick={() => go(stop.page as Page)}>
          Open {stop.page}
        </button>
      ) : today ? (
        <button className="primary" onClick={() => void watchGame(today)}>
          <CalendarDays size={16} /> Watch game
        </button>
      ) : (
        <button className="primary" onClick={() => void moveOn("game")}>
          <FastForward size={16} />{" "}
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
