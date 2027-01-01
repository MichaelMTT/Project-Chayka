import { rightsKnowledge, unsignedRights } from "./franchise/viewerKnowledge.mts";
import { draftLabel } from "./franchise/draftEligibility.mts";
import { restorePanels } from "./ui/tableHistory.mts";
import { WorldSearch } from "./ui/WorldSearch";
import { calendarGames } from "./franchise/preseason.mts";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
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
  Globe2,
  Trophy,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  affiliateToday,
  affiliateView,
  isAffiliateGame,
  nextAffiliateGame,
} from "./franchise/affiliate.mts";
import { pageLabel } from "./ui/labels.mts";
import { matches } from "./franchise/filters.mts";
import "./navigation.css";
import { D1, D3 } from "./franchise/collegeData.mts";
import { openListing } from "./ui/store";
import { findPlayers } from "./ui/find";
import { Ticker } from "./ui/Ticker";
import { Alerts, Notices } from "./ui/Alerts";
import { Confirmation } from "./ui/Confirmation";
import { engine } from "./engine/registry.mts";
import { briefing } from "./franchise/briefing.mts";
import { clubName, clubOf, longDate, shortDate, overall } from "./franchise/core.mts";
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
  forward,
  closeMatch,
  finishGame,
  go,
  type Page,
  halt,
  moveOn,
  openDirectory,
  openClub,
  openPage,
  openPlayer,
  saveNow,
  setLevel,
  useFranchise,
  useLevel,
  watchGame,
  aboutGame,
} from "./ui/store";
import { levelled, levels, type Level } from "./ui/pages.mts";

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
  ["Home", "Inbox", "Calendar", "Social"],
  ["Roster", "Coaching"],
  ["Contracts", "Trades", "Free agents", "Draft", "Front office"],
  ["League", "Statistics"],
  ["Settings"],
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

/** A message about an answer that is due today, which stops the calendar */
const waits = (note: string) => /last day to answer/.test(note);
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
    restoring,
    ahead,
    recap,
    moment,
  } = useFranchise();
  const level = useLevel();
  // A frame can run before React commits. Child tables consume their saved positions
  // in layout effects, so only retire this snapshot once the destination is mounted.
  useLayoutEffect(() => {
    if (!restoring) return;
    restorePanels(restoring);
    if (useFranchise.getState().restoring === restoring)
      useFranchise.setState({ restoring: undefined });
  }, [restoring]);
  // The AHL as a career of its own, for the pages that follow the switch
  const farm = l && level === "AHL" ? affiliateView(l) : null;
  const club = l ? clubOf(farm ?? l, l.user) : null;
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
    // The calendar stands still for this one, so the reason stays in sight.
    if (waits(note)) return;
    const t = setTimeout(() => useFranchise.setState({ note: "" }), 6000);
    return () => clearTimeout(t);
  }, [note, error]);
  useEffect(() => {
    if ((!trail.length && !ahead.length) || ask || busy || open || moment) return;
    const previous = (event: MouseEvent | KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const pressed = (key: string, button: number) =>
        "key" in event
          ? event.altKey && event.key === key && !event.repeat
          : event.button === button;
      const step =
        trail.length && pressed("ArrowLeft", 3)
          ? back
          : ahead.length && pressed("ArrowRight", 4)
            ? forward
            : null;
      if (!step) return;
      event.preventDefault();
      step();
    };
    window.addEventListener("keydown", previous);
    window.addEventListener("auxclick", previous);
    return () => {
      window.removeEventListener("keydown", previous);
      window.removeEventListener("auxclick", previous);
    };
  }, [trail, ahead, ask, busy, open, moment]);
  const returningFromReplay = useRef(false);
  useEffect(() => {
    if (open) {
      returningFromReplay.current = !!open.match.recorded;
      return;
    }
    if (!returningFromReplay.current) return;
    returningFromReplay.current = false;
    const watch = document.querySelector<HTMLButtonElement>("[data-watch-recording]");
    if (!watch) return;
    const restore = () => {
      if (document.activeElement === document.body && watch.isConnected) watch.focus();
    };
    if (!watch.disabled) return restore();
    const ready = new MutationObserver(() => {
      ready.disconnect();
      restore();
    });
    ready.observe(watch, { attributes: true, attributeFilter: ["disabled"] });
    return () => ready.disconnect();
  }, [open, page, game]);
  const View = views[page];
  // A game knows its league, whatever the switch says.
  const inside = l && game && isAffiliateGame(game) ? affiliateView(l) : l;
  const seen = inside && game ? calendarGames(inside).find((g) => g.id === game) : undefined;
  const news = recap?.[level];
  const recapped = !!news && recap?.origin === trail.at(-1) && hasNews(news);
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
      {l && !open && !busy && !ask && !moment && !recapped && <Alerts l={l} />}
      {l && !open && !moment && <Ticker l={l} busy={!!busy} />}
      {ask && <Confirmation request={ask} />}
      {(error || note) && (
        <div
          className="fx-message"
          role={error ? "alert" : "status"}
          data-error={!!error || undefined}
        >
          <span>{error || note}</span>
          {!error && waits(note) && (
            <button
              className="primary"
              onClick={() => {
                useFranchise.setState({ note: "" });
                openPage("Inbox", "Decisions");
              }}
            >
              Open decisions
            </button>
          )}
          <button onClick={() => useFranchise.setState({ error: "", note: "" })}>Dismiss</button>
        </div>
      )}
      {open ? (
        <MatchCentre
          key={open.match.setup.matchId + open.title}
          match={open.match}
          title={open.title}
          side={open.side}
          about={open.game && l ? aboutGame(l, open.game) : undefined}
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
              <GamePage key={seen.id} l={inside!} game={seen} />
            ) : (
              <PreviewPage key={seen.id} l={inside!} game={seen} />
            ))
          )}
          {/* The page stays open under a player or game, so Back finds its filters and lists. */}
          <div className="fx-under" hidden={!!moment || !!(player && l.players[player]) || !!seen}>
            {/* Kept under a player or page opened from it, so Back finds it. */}
            {recapped && (
              <Recap key={level + (news.games[0]?.id ?? news.to)} l={farm ?? l} r={news} />
            )}
            <div className="fx-under" hidden={recapped}>
              <View
                key={levelled.includes(page) ? level : ""}
                l={(levelled.includes(page) && farm) || l}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
/** What Back leads to: a player, a game or a page */
const placeOf = (l: League, to: ReturnType<typeof useFranchise.getState>["trail"][number]) =>
  to.player && l.players[to.player]
    ? l.players[to.player].name
    : to.game
      ? "the game"
      : pageLabel(to.page);
const nth = (n: number) =>
  n + (n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th"));
function Bar({ l, locked, onLeave }: { l: League | null; locked: boolean; onLeave: () => void }) {
  const { page, player, game, busy, open, trail, ahead, moment, saveStatus, recap, tab } =
    useFranchise();
  const previous = trail.at(-1);
  const backTitle = l && previous ? "Back to " + placeOf(l, previous) : "Back";

  // A replay may come from another engine than the one new games use.
  const info = open?.match.engine ?? engine().info;
  const level = useLevel();
  const world = page === "League" && tab.League === "Other leagues" && level !== "AHL";
  const v = l && level === "AHL" ? affiliateView(l) : l;
  const row = v && rowOf(v, v.user);
  const club = v && clubOf(v, v.user);
  const unread = useMemo(() => l?.news.filter((n) => !n.read).length ?? 0, [l?.news]);
  const week = useMemo(() => (l ? briefing(l) : null), [l]);
  const decisions = week ? week.items.length + week.more : 0;
  const place = useMemo(
    () =>
      v && club && row?.gp
        ? conferenceOf(v, club.conference).findIndex((r) => r.clubId === v.user) + 1
        : 0,
    [v],
  );
  return (
    <header className="management">
      {l && (
        <nav aria-label="Main">
          {groups.map((group, i) => (
            <div
              role="group"
              aria-label={["Today", "Team", "Front Office", "League", "Settings"][i]}
              key={group[0]}
              style={{ "--n": group.length + Number(group.includes("League")) } as CSSProperties}
            >
              {group.map((name) => {
                const active = page === name && !world;
                const Icon = icons[name];
                const label = pageLabel(name);
                const count = name === "Inbox" ? unread : 0;
                return (
                  <button
                    key={name}
                    title={count ? `${label}, ${count} unread` : label}
                    aria-label={label}
                    aria-description={count ? count + " unread messages" : undefined}
                    aria-current={!locked && active && !player && !game ? "page" : undefined}
                    data-inside={(!locked && active) || undefined}
                    disabled={!!busy}
                    onClick={() => {
                      if (locked) onLeave();
                      if (useFranchise.getState().open) return;
                      if (name === "League" && tab.League === "Other leagues") {
                        if (locked || recap || moment) return go("League", "Standings", level);
                        return openPage("League", "Standings", level);
                      }
                      if (locked || recap || moment || name === page)
                        go(name, name === "Coaching" ? "Lines" : undefined);
                      else openPage(name, name === "Coaching" ? "Lines" : undefined, level);
                    }}
                  >
                    <Icon size={20} aria-hidden="true" />
                    <span>{label}</span>
                    {count > 0 && <i aria-hidden="true">{count > 99 ? "99+" : count}</i>}
                  </button>
                );
              })}
              {group.includes("League") && (
                <button
                  aria-label="Hockey World"
                  title="Hockey World"
                  aria-current={!locked && world && !player && !game ? "page" : undefined}
                  data-inside={(!locked && world) || undefined}
                  disabled={!!busy}
                  onClick={() => {
                    if (locked) onLeave();
                    if (useFranchise.getState().open) return;
                    if (locked || recap || moment)
                      go("League", "Other leagues/Prospect leagues", "NHL");
                    openDirectory();
                  }}
                >
                  <Globe2 size={20} aria-hidden="true" />
                  <span>Hockey World</span>
                </button>
              )}
            </div>
          ))}
        </nav>
      )}
      {l && club && row && !locked && (
        <div className="toolbar">
          <button
            className="fx-history"
            onClick={back}
            title={backTitle + " (Alt+Left)"}
            aria-keyshortcuts="Alt+ArrowLeft"
            aria-label={backTitle}
            disabled={!!busy || !previous || !!moment}
          >
            <ArrowLeft size={18} aria-hidden="true" />
            {!player && !game && <span>Back</span>}
          </button>
          {ahead.length > 0 && (
            <button
              className="fx-history fx-forward"
              onClick={forward}
              title="Forward (Alt+Right)"
              aria-keyshortcuts="Alt+ArrowRight"
              aria-label="Forward"
              disabled={!!busy || !!moment}
            >
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          )}
          <button
            className="club-wire"
            title={clubName(club)}
            aria-label={"Open " + clubName(club)}
            disabled={!!busy}
            onClick={() => openClub(l.user, level)}
          >
            <Crest club={club} size={48} />
            <div>
              <strong>{clubName(club)}</strong>
              <b className="team-short">{club.short}</b>
              <span>
                <b>{recordText(row)}</b> {row.pts} pts
                {place > 0 && `, ${nth(place)} ${club.conference.replace(/ern$/, "")}`}
              </span>
            </div>
          </button>
          <LevelSwitch l={l} level={level} />
          <button
            className="crumb"
            title="Open schedule"
            disabled={!!busy}
            onClick={() => openPage("Calendar", undefined, level)}
            data-busy={!!busy || undefined}
          >
            <time dateTime={l.date}>{longDate(busy && /^\d/.test(busy) ? busy : l.date)}</time>
            <span>{level === "AHL" && !levelled.includes(page) ? "Organization" : v!.phase}</span>
          </button>
          {info.preview && <Preview />}
          <Finder l={l} level={level} />
          <Notices l={l} decisions={decisions} icon={<Bell size={18} aria-hidden="true" />} />
          <button
            className="fx-save"
            aria-label={(saveStatus || "Save") + ". Save this career"}
            disabled={!!busy}
            onClick={saveNow}
            title={(saveStatus || "Save") + ". Save this career"}
          >
            <Save size={16} aria-hidden="true" /> <span>{saveStatus ?? "Save"}</span>
          </button>
          <Advance l={l} level={level} />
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
/** Moves every page about a team between the NHL club and its affiliate. */
function LevelSwitch({ l, level }: { l: League; level: Level }) {
  const busy = useFranchise((s) => s.busy);
  const v = affiliateView(l);
  const about = {
    NHL: { name: clubName(clubOf(l, l.user)), tonight: !!userGame(l) },
    AHL: { name: clubName(clubOf(v, l.user)), tonight: !!affiliateToday(l) },
  };
  return (
    <div className="fx-level" role="group" aria-label="Team to manage" data-level={level}>
      {levels.map((x) => {
        const { name, tonight } = about[x],
          text = `${name}, ${x}${tonight ? ", plays tonight" : ""}`;
        return (
          <button
            key={x}
            aria-pressed={x === level}
            aria-label={text}
            title={text}
            disabled={!!busy}
            onClick={() => setLevel(x)}
          >
            {x}
            {tonight && <i aria-hidden="true" />}
          </button>
        );
      })}
    </div>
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
function Finder({ l, level }: { l: League; level: Level }) {
  const [q, set] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLElement>(null);
  const college =
    q.trim().length >= 2
      ? [...D1, ...D3]
          .filter(
            (x) =>
              matches(x.name, q) &&
              (!x.unsignedId ||
                !Object.values(l.players).some(
                  (p) => p.worldOrigin?.id === "person/" + x.unsignedId,
                )),
          )
          .slice(0, 6)
      : [];
  const jump = (x: (typeof college)[number]) => {
    openListing(D3.includes(x) ? "local-d3" : "local-d1", String(x.school), x.key);
    set("");
  };
  const found = q.trim() ? findPlayers(l, q) : [];
  const teams = q.trim()
    ? (level === "AHL" ? affiliateView(l) : l).clubs
        .filter((c) => matches(clubName(c) + " " + c.short, q))
        .slice(0, 4)
    : [];
  const team = (id: string) => {
    input.current?.focus();
    openClub(id, level);
    set("");
  };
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
    input.current?.focus();
    openPlayer(id);
    set("");
  };
  return (
    <div className="quick">
      <Search size={16} />
      <input
        ref={input}
        value={q}
        placeholder="Search"
        aria-description="Search players, teams and leagues"
        aria-label="Find a player or team"
        aria-keyshortcuts="Control+k"
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") set("");
          if (e.key === "Enter") {
            e.preventDefault();
            results.current?.querySelector<HTMLButtonElement>("button")?.click();
          }
        }}
      />
      {!q && <kbd>Ctrl K</kbd>}
      {q.trim() && (
        <section ref={results}>
          {teams.map((c) => (
            <button key={c.id} onClick={() => team(c.id)}>
              <Crest club={c} size={32} />
              <strong>{clubName(c)}</strong>
              <span>{level} team</span>
            </button>
          ))}{" "}
          {found.length
            ? found.map((p) => (
                <button key={p.id} onClick={() => choose(p.id)}>
                  <Badge l={l} p={p} />
                  <strong>{p.name}</strong>
                  <span>
                    {p.position},{" "}
                    {p.clubId
                      ? clubName(clubOf(l, p.clubId))
                      : p.status === "pool"
                        ? draftLabel(l, p)
                        : p.status === "free"
                          ? "Free agent"
                          : "No team"}
                  </span>
                  {unsignedRights(p) ? (
                    <span aria-label="Scouting estimate">{rightsKnowledge(l, p)?.label}</span>
                  ) : (
                    p.status !== "pool" && <Rating v={overall(p)} />
                  )}
                </button>
              ))
            : null}
          {college.map((x) => (
            <button key={x.key} onClick={() => jump(x)}>
              <span>{D3.includes(x) ? "D3" : "D1"}</span>
              <strong>{x.name}</strong>
              <span>
                {x.position} · {x.team}
              </span>
            </button>
          ))}
          <WorldSearch
            l={l}
            query={q}
            clear={() => set("")}
            empty={!teams.length && !found.length && !college.length}
          />
        </section>
      )}
    </div>
  );
}
function Advance({ l, level }: { l: League; level: Level }) {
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
  const farm = level === "AHL",
    v = farm ? affiliateView(l) : l;
  // What stops the calendar is always about the NHL club.
  const stop = blocker(l),
    today = farm ? affiliateToday(l) : userGame(l),
    next = farm ? nextAffiliateGame(l) : nextUserGame(l),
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
          <Crest club={clubOf(v, next.home === l.user ? next.away : next.home)} size={30} />
        </span>
      )}
      {stop ? (
        <button
          className="primary"
          onClick={() =>
            go(
              stop.page as Page,
              stop.page === "Contracts"
                ? "Payroll"
                : stop.page === "Roster"
                  ? "Players"
                  : undefined,
              "NHL",
            )
          }
        >
          Open {pageLabel(stop.page)}
        </button>
      ) : today ? (
        <button className="primary" onClick={() => void watchGame(today)}>
          <Play size={18} aria-hidden="true" /> Watch game
        </button>
      ) : (
        <button className="primary" onClick={() => void moveOn(farm ? "farm" : "game")}>
          <FastForward size={18} aria-hidden="true" />{" "}
          {!farm && l.preseason && v.phase === "Training camp"
            ? "To " +
              shortDate(next && next.date < l.schedule[0].date ? next.date : l.schedule[0].date)
            : next && (v.phase === "Regular season" || v.phase === "Playoffs")
              ? "Advance to " + shortDate(next.date)
              : "Continue"}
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
          {userGame(l) && affiliateToday(l)
            ? "Simulate both games"
            : today
              ? "Simulate today"
              : "One day"}
        </option>
        <option value="week">One week</option>
        <option value="month">One month</option>
        <option value="phase">
          {l.preseason && l.phase === "Training camp"
            ? "To opening night"
            : "To the end of this phase"}
        </option>
      </select>
    </div>
  );
}
