import {
  ArrowLeft,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  StepBack,
  StepForward,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import type {
  Frame,
  GameState,
  MatchEvent,
  MatchSetup,
  PlayerSheet,
  Side,
  StatLine,
} from "../engine/contract.mts";
import { ink, periodName, Reports } from "../analytics/charts";
import { isShot } from "../analytics/derive.mts";
import { clockStrength, shootoutAttempts } from "./cards.mts";
import { finalPeriods } from "../franchise/recap.mts";
import { decisionGoal } from "../franchise/decisionGoal.mts";
import type { Game, League } from "../franchise/types.mts";
import { clock, percent, savePct, share } from "../franchise/records.mts";
import { Crest, Empty, Energy, Pick, Tabs, Versus, useLogo } from "../ui/parts";
import { useFranchise } from "../ui/store";
import { abilityNote } from "./abilityNote.mts";
import "./abilityNote.css";
import { unitLabels } from "../engine/contract.mts";
import { Bench } from "./Bench";
import { changesOf, say, sheetNow, unitOn } from "./orders.mts";
import { Coach, type CoachSection } from "./Coach";
import { FinalHorn } from "./FinalHorn";
import { Pregame } from "./Pregame";
import { EventCard, LineCard, useFace } from "./EventCard";
import type { MatchController } from "./controller.mts";
import { modeNames, modes, speeds, stepSpeed } from "./playback.mts";
import { rememberPlayback } from "./preferences.mts";
import { leaving } from "./pose.mts";
import { cameras, defaultView, Rink, type View } from "./Rink";
import "./spectator.css";

const last = (name = "") => name.split(" ").slice(1).join(" ") || name;
const viewKey = "blue-line-match-view";
function savedView(): View {
  try {
    const v = { ...defaultView, ...JSON.parse(localStorage.getItem(viewKey) ?? "{}") };
    return cameras.includes(v.camera) ? v : defaultView;
  } catch {
    return defaultView;
  }
}
type Props = {
  match: MatchController;
  title: string;
  /** The bench the user coaches, if any */
  side: Side | null;
  /** The game in its career, seen from its own league. Absent for replays and demos. */
  about?: { l: League; game: Game };
  onBack: () => void;
  /** Files the result. Absent for replays and demos. */
  onFinish?: () => void;
};
export function MatchCentre({ match, title, side, about, onBack, onFinish }: Props) {
  useSyncExternalStore(match.subscribe, match.snapshot);
  const [view, setView] = useState(savedView);
  const [tab, setTab] = useState<"Bench" | "Plays" | "Box score" | "Coach" | "Analytics">(
    side ? "Bench" : "Plays",
  );
  const [coachTab, setCoachTab] = useState<CoachSection>("Systems");
  const [coachJump, setCoachJump] = useState(0);
  const coachPanel = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLElement>(null);
  const replaying = !!match.replay;
  useEffect(() => {
    if (replaying && document.activeElement === document.body)
      stage.current?.querySelector<HTMLButtonElement>(".mx-transport .primary")?.focus();
  }, [replaying]);
  function openCoach(section: CoachSection) {
    setCoachTab(section);
    setTab("Coach");
    setCoachJump((jump) => jump + 1);
  }
  useEffect(() => {
    if (!coachJump) return;
    const selected = '[role="tab"][aria-selected="true"]';
    const panel = coachPanel.current;
    (
      panel?.querySelector<HTMLElement>(`[data-tabs="Game situation"] ${selected}`) ??
      panel?.querySelector<HTMLElement>(selected)
    )?.focus();
  }, [coachJump]);
  function backToGame() {
    setTab("Bench");
    stage.current
      ?.querySelector<HTMLElement>(".mx-period-break .primary, .mx-pregame .primary")
      ?.focus();
  }
  /** The change whose numbers are open. Null is the newest. */
  const [chosen, setChosen] = useState<number | null>(null);
  /** The player whose night is on the card */
  const [asked, ask] = useState<string | null>(null);
  const askAbout = (id: string) => ask((now) => (now === id ? null : id));
  const { setup } = match;
  const logo = useLogo(setup.teams[0].name, 240);
  const change = (v: Partial<View>) => {
    const next = { ...view, ...v };
    setView(next);
    try {
      localStorage.setItem(viewKey, JSON.stringify(next));
    } catch {
      // The view still applies for this game.
    }
  };
  const state = match.state()!;
  const shot = match.shot();
  const events = match.events();
  // A live scorer card already announces the goal. Preserve the text fallback
  // for playback and for recordings without a matching scorer on the sheet.
  const goal = match.goal?.event;
  const announcedByCard =
    goal &&
    !match.recorded &&
    !match.replay &&
    match.time >= match.seen &&
    setup.teams.some((team) => team.players.some((p) => p.id === goal.player));
  const setSpeed = (speed: number) => {
    match.setSpeed(speed);
    rememberPlayback({ speed });
  };
  const faster = (by: 1 | -1) => setSpeed(stepSpeed(match.speed, by));
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.ctrlKey || e.altKey || e.metaKey || /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName))
        return;
      const act: Record<string, () => void> = {
        " ": () => match.play(),
        ArrowLeft: () => match.seek(match.time - 10),
        ArrowRight: () => match.seek(match.time + 10),
        "+": () => faster(1),
        "=": () => faster(1),
        "-": () => faster(-1),
        c: () => change({ camera: cameras[(cameras.indexOf(view.camera) + 1) % cameras.length] }),
        n: () => change({ names: !view.names }),
        h: () => void match.skip(),
        ...(match.advanceTarget ? { Escape: () => match.cancelAdvance() } : {}),
      };
      // Space keeps its normal job on buttons and disclosure controls.
      if (e.key === " " && /^(BUTTON|SUMMARY)$/.test(el.tagName)) return;
      if (!act[e.key]) return;
      e.preventDefault();
      act[e.key]();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const final = match.over && !match.replay;
  /** Nothing has been played yet */
  const before =
    !match.recorded && !match.playing && !match.seen && !match.replay && !match.advanceTarget;
  // The coach has nothing left to change, so the numbers of the game take that place.
  useEffect(() => {
    if (final) setTab((t) => (t === "Coach" || t === "Bench" ? "Box score" : t));
  }, [final]);
  const [home, away] = setup.teams;
  const strength = clockStrength(state.strength, home.short, away.short);
  const possession = shot?.frame.possession;
  const now = shot?.frame ?? state;
  const watch = (e: MatchEvent) => match.watch(e);
  const data = {
    setup,
    engine: match.engine,
    tape: match.tape,
    events,
    until: match.time,
    onEvent: watch,
  };
  const jump = match.recorded || match.finished;
  const advancing = match.advanceTarget;
  const skipDisabled = match.over || match.waiting || !!advancing;
  const advanceDisabled = skipDisabled || !!match.replay;
  return (
    <main
      className="mx"
      style={{ "--away": away.colors.field, "--home": home.colors.field } as CSSProperties}
    >
      <header className="mx-score">
        {[away, home].map((t, k) => {
          const i = 1 - k,
            s: Side = i ? "away" : "home";
          return (
            <div
              key={t.clubId}
              className={i ? "away-side" : "home-side"}
              data-puck={possession === s || undefined}
            >
              <Crest club={{ short: t.short, name: t.name, ...t.colors }} size={46} />
              <div>
                <strong>{t.name}</strong>
                <span>
                  {state.teams[i].shots} {state.teams[i].shots === 1 ? "shot" : "shots"}
                  {state.netEmpty[i] && !final && <em>Empty net</em>}
                  {possession === s && <em>Puck</em>}
                </span>
              </div>
              <button
                className="mx-goals"
                aria-label={`${t.name} ${state.teams[i].score}. Open the box score`}
                onClick={() => setTab("Box score")}
              >
                {/* A new number is a new element, so it moves in when a goal counts. */}
                <b key={state.teams[i].score}>{state.teams[i].score}</b>
              </button>
            </div>
          );
        })}
        <div className="mx-clock" role="timer">
          <b>
            {final
              ? "Final"
              : state.strength === "Shootout"
                ? "SO"
                : clock(shot?.clock ?? state.clock)}
          </b>
          <span>
            {final
              ? match.report?.finish === "REG"
                ? "Regulation"
                : match.report?.finish === "TIE"
                  ? "Tie"
                  : match.report?.finish
              : periodName(now.period, setup.rules.playoff)}
          </span>
          {!final && (
            <span
              data-special={strength === "5 on 5" || strength === "Shootout" ? undefined : true}
            >
              {strength}
            </span>
          )}
        </div>
      </header>
      <div className="mx-body">
        <section className="mx-stage" ref={stage}>
          <div className="mx-rink">
            <Rink match={match} view={view} logo={logo} />
            {match.replay && <div className="mx-tag">Replay</div>}
            {(match.waiting || advancing) && (
              <div className="mx-tag" role="status">
                {advancing ? (jump ? "Finding the end" : "Simulating") : "Buffering"}
              </div>
            )}
            {asked && !match.goal && !match.replay ? (
              <LineCard id={asked} setup={setup} state={state} onClose={() => ask(null)} />
            ) : (
              <EventCard events={events} setup={setup} match={match} />
            )}
            {match.goal?.event.side && (
              <i
                key={match.goal.event.id}
                className="mx-lamp"
                aria-hidden="true"
                style={
                  {
                    "--trim": setup.teams[match.goal.event.side === "home" ? 0 : 1].colors.trim,
                  } as CSSProperties
                }
              />
            )}
            {about && before && (
              <Pregame
                l={about.l}
                game={about.game}
                match={match}
                side={side}
                onLines={() => openCoach("Lines")}
              />
            )}
            {match.intermission && !advancing && !match.replay && (
              <Break
                match={match}
                state={state}
                period={match.intermission.period}
                onCoach={side ? openCoach : undefined}
              />
            )}
            {final && match.report && (
              <FinalHorn
                match={match}
                report={match.report}
                side={side}
                about={about}
                onFinish={onFinish}
                onBack={onBack}
              />
            )}
            <Penalties state={state} setup={setup} at={shot} onPlayer={askAbout} />
            {state.strength === "Shootout" && !final && <Shootout events={events} setup={setup} />}
          </div>
          <Timeline
            match={match}
            side={side}
            onChange={(at) => {
              setChosen(at);
              setTab("Bench");
            }}
          />
          <div className="mx-controls">
            <div className="mx-transport" role="group" aria-label="Game playback">
              <button onClick={onBack}>
                <ArrowLeft size={16} /> {onFinish && !match.finished ? "Leave" : "Back"}
              </button>
              <button
                className="primary"
                onClick={() => {
                  if (match.over && !match.replay) match.seek(0);
                  match.play();
                }}
              >
                {match.replay ? (
                  <SkipForward size={17} />
                ) : match.over ? (
                  <RotateCcw size={17} />
                ) : match.playing || advancing ? (
                  <Pause size={17} />
                ) : (
                  <Play size={17} />
                )}
                {match.replay
                  ? "End replay"
                  : match.over
                    ? "Watch again"
                    : advancing
                      ? jump
                        ? "Cancel jump"
                        : "Cancel simulation"
                      : match.playing
                        ? "Pause"
                        : "Play"}
              </button>
              <button
                title="Next moment (H)"
                aria-keyshortcuts="H"
                aria-disabled={skipDisabled || undefined}
                onClick={() => {
                  if (!skipDisabled) void match.skip();
                }}
              >
                <SkipForward size={16} /> Next moment
              </button>
              <button
                title={jump ? undefined : "Stop at the next intermission or the final horn"}
                aria-disabled={advanceDisabled || undefined}
                onClick={() => {
                  if (!advanceDisabled) void match.advanceTo("period");
                }}
              >
                {jump ? "Jump to period end" : "Sim period"}
              </button>
              <button
                title={jump ? undefined : "Simulate to the final horn, skipping intermissions"}
                aria-disabled={advanceDisabled || undefined}
                onClick={() => {
                  if (!advanceDisabled) void match.advanceTo("end");
                }}
              >
                {jump ? "Jump to final" : "Sim to end"}
              </button>
            </div>
            <div className="mx-view-controls" role="group" aria-label="Playback settings">
              <button
                aria-label="Back 10 seconds"
                title="Back 10 seconds"
                disabled={!!advancing}
                onClick={() => match.seek(match.time - 10)}
              >
                <StepBack size={16} />
              </button>
              <button
                aria-label="Forward 10 seconds"
                title="Forward 10 seconds"
                disabled={!!advancing}
                onClick={() => match.seek(match.time + 10)}
              >
                <StepForward size={16} />
              </button>
              <Pick
                label="Speed"
                value={String(match.speed)}
                list={speeds.map(String)}
                names={Object.fromEntries(speeds.map((s) => [s, s + "×"]))}
                onChange={(v) => setSpeed(+v)}
              />
              <Pick
                label="Show"
                value={match.mode}
                list={modes}
                names={modeNames}
                onChange={(mode) => {
                  match.setMode(mode);
                  rememberPlayback({ mode });
                }}
              />
              <Pick
                label="Camera"
                value={view.camera}
                list={cameras}
                onChange={(camera) => change({ camera })}
              />
              <details className="mx-layers">
                <summary>Layers</summary>
                <div>
                  {(["names", "passes", "shots", "trail", "energy"] as const).map((k) => (
                    <label key={k}>
                      <input
                        type="checkbox"
                        checked={view[k]}
                        onChange={(e) => change({ [k]: e.target.checked })}
                      />
                      {
                        {
                          names: "Player names",
                          passes: "Passes",
                          shots: "Shots",
                          trail: "Puck trail",
                          energy: "Energy rings",
                        }[k]
                      }
                    </label>
                  ))}
                  <label>
                    <input
                      type="checkbox"
                      checked={match.autoReplay}
                      onChange={(e) => {
                        match.autoReplay = e.target.checked;
                        rememberPlayback({ autoReplay: match.autoReplay });
                        change({});
                      }}
                    />
                    Replay goals
                  </label>
                </div>
              </details>
            </div>
            <span className="mx-title">{title}</span>
          </div>
          {match.error && (
            <p className="mx-error" role="alert">
              The engine stopped: {match.error}
            </p>
          )}
          <OnIce
            state={state}
            setup={setup}
            frame={shot?.frame}
            match={match}
            asked={asked}
            onPlayer={askAbout}
          />
        </section>
        <aside className="mx-side">
          <Tabs
            label="Game panels"
            list={
              side
                ? (["Bench", "Plays", "Box score", "Coach", "Analytics"] as const)
                : (["Plays", "Box score", "Analytics"] as const)
            }
            value={tab}
            onChange={setTab}
          />
          <div className="mx-panel">
            {side && (
              // Kept mounted so unsent line changes survive a look at another panel.
              <div ref={coachPanel} hidden={tab !== "Coach"}>
                <Coach
                  match={match}
                  side={side}
                  state={state}
                  tab={coachTab}
                  onTab={setCoachTab}
                  onReturn={match.intermission || (about && before) ? backToGame : undefined}
                />
              </div>
            )}
            {side && tab === "Bench" && (
              <Bench match={match} side={side} state={state} chosen={chosen} onChoose={setChosen} />
            )}
            {tab === "Plays" && <Plays events={events} setup={setup} onEvent={watch} />}
            {tab === "Box score" && <Box state={state} setup={setup} />}
            {tab === "Analytics" && <Reports {...data} />}
          </div>
        </aside>
      </div>
      <span className="sr-only" aria-live="polite">
        {goal && !announcedByCard ? goal.text : ""}
      </span>
    </main>
  );
}
function Timeline({
  match,
  side,
  onChange,
}: {
  match: MatchController;
  side: Side | null;
  /** Opens the numbers around a coaching change */
  onChange: (at: number) => void;
}) {
  const end = Math.max(match.over ? match.tape.end : match.seen, 1);
  return (
    <div className="mx-timeline">
      <input
        type="range"
        aria-label="Game timeline"
        min={0}
        max={end}
        step={0.1}
        value={match.time}
        onChange={(e) => match.seek(+e.target.value)}
      />
      {match.marks().map((e) => (
        <button
          key={e.id}
          style={{
            left: (e.t / end) * 100 + "%",
            background: match.setup.teams[e.side === "home" ? 0 : 1].colors.trim,
          }}
          aria-label={`Replay: ${e.text}`}
          title={e.text}
          onClick={() => match.watch(e)}
        />
      ))}
      {match.tape.events
        .filter((e) => e.type === "period-start" && e.period > 1 && e.t <= match.seen)
        .map((e) => (
          <i key={e.id} style={{ left: (e.t / end) * 100 + "%" }} />
        ))}
      {side &&
        changesOf(match.receipts, side).map((c) => {
          const what = say(
            c.receipts.map((r) => r.command),
            match.setup,
          );
          return (
            <button
              key={c.at}
              data-change
              style={{ left: (c.at / end) * 100 + "%" }}
              aria-label={"Your change: " + what}
              title={what}
              onClick={() => onChange(c.at)}
            />
          );
        })}
    </div>
  );
}
function Penalties({
  state,
  setup,
  at,
  onPlayer,
}: {
  state: GameState;
  setup: MatchSetup;
  at?: { clock: number; frame: { period: number } };
  onPlayer: (id: string) => void;
}) {
  if (!state.penalties.length) return null;
  // States come every few seconds. The clock says how much has run since.
  const run = at?.frame.period === state.period ? Math.max(0, state.clock - at.clock) : 0;
  return (
    <div className="mx-box">
      {state.penalties.map((p) => {
        const t = setup.teams[p.side === "home" ? 0 : 1];
        return (
          <button
            key={p.player}
            style={{ borderColor: t.colors.trim }}
            onClick={() => onPlayer(p.player)}
          >
            <b>{clock(Math.max(0, p.remaining - run))}</b>
            <span>
              {t.short} {last(t.players.find((x) => x.id === p.player)?.name)}
            </span>
            <small>{p.infraction}</small>
          </button>
        );
      })}
    </div>
  );
}
/** Attempts so far, one mark each */
function Shootout({ events, setup }: { events: MatchEvent[]; setup: MatchSetup }) {
  const tries = events.filter((e) => e.type === "shootout");
  return (
    <div className="mx-box">
      {(["away", "home"] as const).map((side) => {
        const t = setup.teams[side === "home" ? 0 : 1],
          list = tries.filter((e) => e.side === side);
        const goals = list.filter((e) => e.outcome === "goal").length;
        return (
          <div key={side} style={{ borderColor: t.colors.trim }}>
            <b>{goals}</b>
            <span>{t.short}</span>
            <small aria-label={shootoutAttempts(goals, list.length)}>
              {list.map((e) => (e.outcome === "goal" ? "●" : "○")).join(" ") || "–"}
            </small>
          </div>
        );
      })}
    </div>
  );
}
const order = ["LW", "C", "RW", "LD", "RD", "G"];
/** Who is out for both clubs now. Someone on the way to the bench is not. */
function OnIce({
  state,
  setup,
  frame,
  match,
  asked,
  onPlayer,
}: {
  state: GameState;
  setup: MatchSetup;
  frame?: Frame;
  match: MatchController;
  asked: string | null;
  onPlayer: (id: string) => void;
}) {
  const face = useFace(setup);
  const all = new Map(
    setup.teams.flatMap((t, i) => t.players.map((p) => [p.id, { p, i }] as const)),
  );
  // Departing players remain in the motion list. Only older recordings need the inferred boundary.
  const recorded = frame ?? { onIce: [] };
  const off = leaving(
    recorded,
    (id) => all.get(id)?.i ?? 0,
    (id) => all.get(id)?.p.position === "G",
  );
  const out = recorded.onIce.filter((id) => !off.has(id));
  return (
    <div className="mx-onice">
      {[1, 0].map((i) => {
        const t = setup.teams[i],
          u = state.units[i],
          { lines } = sheetNow(setup, i ? "away" : "home", match.receipts);
        const unit =
          u.reduced && lines[u.reduced]
            ? unitOn(lines[u.reduced]!, out)
            : u.special
              ? unitOn(u.special === "pp" ? lines.powerPlay : lines.penaltyKill, out)
              : -1;
        const label =
          state.strength === "Shootout"
            ? "Shootout"
            : u.reduced
              ? unitLabels[u.reduced] + (unit < 0 ? "" : ", unit " + (unit + 1))
              : u.special
                ? (u.special === "pp" ? "Power play" : "Penalty kill") +
                  (unit < 0 ? "" : ", unit " + (unit + 1))
                : `Line ${u.forwards + 1}, pair ${u.defence + 1}`;
        return (
          <section
            key={t.clubId}
            aria-label={t.name + " on the ice"}
            style={{ "--stripe": t.colors.trim, "--club": t.colors.field } as CSSProperties}
          >
            <h3>
              {t.short} <span>{label}</span>
            </h3>
            <ul>
              {out
                .map((id) => all.get(id)!)
                .filter((x) => x.i === i)
                .sort((a, b) => order.indexOf(a.p.position) - order.indexOf(b.p.position))
                .map(({ p }) => {
                  const s = state.players[p.id],
                    goalie = p.position === "G";
                  return (
                    <li key={p.id} title={`${p.number} ${p.name}, ${p.position}`}>
                      <button
                        className="mx-ask"
                        aria-label={`${p.name} tonight`}
                        aria-pressed={asked === p.id}
                        onClick={() => onPlayer(p.id)}
                      />
                      <div className="mx-face">
                        <i>{p.number}</i>
                        {face(p, 64)}
                      </div>
                      <b>{last(p.name)}</b>
                      <Energy value={state.energy?.[p.id]} />
                      <small>
                        <span>{p.position}</span>
                        <span title={goalie ? "Saves and shots" : "Time on ice"}>
                          {goalie ? `${s.sa - s.ga}/${s.sa}` : clock(s.toi)}
                        </span>
                      </small>
                    </li>
                  );
                })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
/** Engines that name the shot write the whole sentence. The others get one here. */
export function playText(e: MatchEvent, setup: MatchSetup) {
  const p =
    e.type === "shot" &&
    !e.shotType &&
    setup.teams.flatMap((t) => t.players).find((x) => x.id === e.player);
  if (!p) return e.text;
  return `${p.name} ${{ saved: "has a shot saved", missed: "misses the net", blocked: "has a shot blocked" }[e.outcome as string] ?? "shoots"}`;
}
const filters = ["Key plays", "Shots", "Goals", "Penalties", "Everything"] as const;
function Plays({
  events,
  setup,
  onEvent,
}: {
  events: MatchEvent[];
  setup: MatchSetup;
  onEvent: (e: MatchEvent) => void;
}) {
  const [filter, setFilter] = useState<(typeof filters)[number]>("Key plays");
  const [selected, setSelected] = useState<MatchEvent["id"] | null>(null);
  const filterBox = useRef<HTMLDivElement>(null);
  const open = useFranchise((s) => s.open);
  // Affiliate clubs keep the parent club ID in the game setup.
  const userClub = useFranchise((s) => s.league?.user);
  const list = useMemo(() => {
    const keep = (e: MatchEvent) =>
      filter === "Everything"
        ? true
        : filter === "Goals"
          ? e.type === "goal" || e.type === "shootout"
          : filter === "Shots"
            ? isShot(e) || e.type === "goal"
            : filter === "Penalties"
              ? e.type === "penalty"
              : e.importance > 1 ||
                [
                  "period-start",
                  "stoppage",
                  "goalie-change",
                  "timeout",
                  "injury",
                  "coaching",
                ].includes(e.type);
    return events
      .filter((e) => keep(e) && !(e.type === "shot" && e.outcome === "goal"))
      .slice(-120)
      .reverse();
  }, [events.length, filter]);
  const play = selected !== null ? list.find((e) => e.id === selected) : undefined;
  const note = open && userClub && play ? abilityNote(open, userClub, play) : undefined;
  return (
    <>
      <div className="mx-filter" ref={filterBox}>
        <Pick label="Show" value={filter} list={filters} onChange={setFilter} />
        <span className="fx-muted">Select a play to replay it</span>
      </div>
      {note && (
        <details className="mx-ability-note" key={selected}>
          <summary>Ability effect</summary>
          <p>{note}</p>
        </details>
      )}
      {!list.length && <Empty>Nothing yet.</Empty>}
      <ol className="mx-plays">
        {list.map((e) => {
          const t = e.side ? setup.teams[e.side === "home" ? 0 : 1] : null;
          return (
            <li key={e.id} data-type={e.type}>
              <button
                aria-current={selected === e.id || undefined}
                onClick={(click) => {
                  // Replay rewinds the list. Keep keyboard focus on its persistent filter.
                  if (click.detail === 0) filterBox.current?.querySelector("select")?.focus();
                  setSelected(e.id);
                  onEvent(e);
                }}
                style={{ "--stripe": t?.colors.trim ?? "#777" } as CSSProperties}
              >
                <span>
                  {periodName(e.period, setup.rules.playoff)} {clock(e.clock)}
                </span>
                <b>{t?.short}</b>
                <strong>
                  {e.type === "goal" ? "Goal. " : ""}
                  {playText(e, setup)}
                  {e.games ? ` Suspended ${e.games} ${e.games > 1 ? "games" : "game"}.` : ""}
                </strong>
                {e.type === "goal" ? (
                  <em>
                    {e.score[1]}–{e.score[0]}
                  </em>
                ) : (
                  e.xg != null && <em>{e.xg.toFixed(2)} xG</em>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </>
  );
}
export function FinalScore({
  onTeam,
  periods,
  clubs,
  score,
}: {
  onTeam?: (i: number) => void;
  periods: ReturnType<typeof finalPeriods>;
  clubs: string[];
  score: number[];
}) {
  if (!periods) return null;
  return (
    <table className="fx-table" aria-label="Goals by period">
      <thead>
        <tr>
          <th>Team</th>
          {periods.names.map((n) => (
            <th key={n}>{n}</th>
          ))}
          <th>Total</th>
        </tr>
      </thead>
      <tbody>
        {[1, 0].map((i) => (
          <tr key={i}>
            <td>
              {onTeam ? (
                <button className="fx-name" onClick={() => onTeam(i)}>
                  {clubs[i]}
                </button>
              ) : (
                clubs[i]
              )}
            </td>
            {periods.goals[i].map((g, p) => (
              <td key={p}>{g}</td>
            ))}
            <td>
              <b>{score[i]}</b>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
export function ScoreGrid({ state, setup }: { state: GameState; setup: MatchSetup }) {
  const n = Math.max(3, state.byPeriod[0].length);
  return (
    <table className="fx-table">
      <thead>
        <tr>
          <th>Team</th>
          {Array.from({ length: n }, (_, p) => (
            <th key={p}>{p < 3 ? p + 1 : periodName(p + 1, setup.rules.playoff)}</th>
          ))}
          <th>T</th>
        </tr>
      </thead>
      <tbody>
        {[1, 0].map((i) => (
          <tr key={i}>
            <td>{setup.teams[i].short}</td>
            {Array.from({ length: n }, (_, p) => (
              <td key={p}>
                {p === 4 && state.strength === "Shootout"
                  ? state.teams[i].score - state.byPeriod[i].reduce((a, b) => a + b, 0)
                  : (state.byPeriod[i][p] ?? "–")}
              </td>
            ))}
            <td>
              <b>{state.teams[i].score}</b>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
export function TeamStats({
  state,
  setup,
  short,
}: {
  state: GameState;
  setup: MatchSetup;
  /** Only the main numbers. The box score has them all. */
  short?: boolean;
}) {
  const [h, a] = state.teams;
  const colors: [string, string] = [ink(setup, 1), ink(setup, 0)];
  const row = (label: string, x: number | null, y: number | null, show?: (v: number) => string) => (
    <Versus key={label} label={label} a={x} b={y} colors={colors} show={show} />
  );
  return (
    <div className="mx-versus">
      <div className="mx-versus-head">
        <b>{setup.teams[1].short}</b>
        <b>{setup.teams[0].short}</b>
      </div>
      <p className="ax-note">
        Power play: {setup.teams[1].short} {a.ppGoals}/{a.ppChances}, {setup.teams[0].short}{" "}
        {h.ppGoals}/{h.ppChances}
      </p>
      {row("Shots on goal", a.shots, h.shots)}
      {row("Shot attempts", a.attempts, h.attempts)}
      {row("Expected goals", a.xg, h.xg, (v) => v.toFixed(2))}
      {row(
        "Possession",
        share(a.possession, h.possession),
        share(h.possession, a.possession),
        (v) => percent(v, 0),
      )}
      {row("Attacking zone", a.zone, h.zone, clock)}
      {row("Faceoffs won", a.fow, h.fow)}
      {!short && (
        <>
          {row("Hits", a.hits, h.hits)}
          {row("Blocked shots", a.blocks, h.blocks)}
          {row(
            "Passes completed",
            share(a.passesCompleted, a.passes - a.passesCompleted),
            share(h.passesCompleted, h.passes - h.passesCompleted),
            (v) => percent(v, 0),
          )}
          {row("Controlled entries", a.entriesCarried, h.entriesCarried)}
          {row("Takeaways", a.takeaways, h.takeaways)}
          {row("Giveaways", a.giveaways, h.giveaways)}
          {row("Penalty minutes", a.pim, h.pim)}
        </>
      )}
    </div>
  );
}
export function PlayerLines({
  state,
  setup,
  side,
}: {
  state: GameState;
  setup: MatchSetup;
  side: 0 | 1;
}) {
  const t = setup.teams[side];
  const rows = t.players.map((p) => ({ p, s: state.players[p.id] }));
  const worth = (s: StatLine) => (s.g + s.a) * 100 + s.g * 10 + s.sog;
  return (
    <>
      <table className="fx-table">
        <thead>
          <tr>
            <th>{t.short} skaters</th>
            <th>G</th>
            <th>A</th>
            <th>+/-</th>
            <th>S</th>
            <th>xG</th>
            <th>HIT</th>
            <th>BLK</th>
            <th>PIM</th>
            <th>FO</th>
            <th>TOI</th>
          </tr>
        </thead>
        <tbody>
          {rows
            .filter((r) => r.p.position !== "G")
            .sort((a, b) => worth(b.s) - worth(a.s) || b.s.toi - a.s.toi)
            .map(({ p, s }) => (
              <tr key={p.id}>
                <td>
                  {last(p.name)} <span className="fx-muted">{p.position}</span>
                </td>
                <td>{s.g}</td>
                <td>{s.a}</td>
                <td>{s.plusMinus > 0 ? "+" + s.plusMinus : s.plusMinus}</td>
                <td>{s.sog}</td>
                <td>{s.xg === null ? "—" : s.xg.toFixed(2)}</td>
                <td>{s.hits}</td>
                <td>{s.blocks}</td>
                <td>{s.pim}</td>
                <td>{s.fow + s.fol ? `${s.fow}/${s.fow + s.fol}` : "–"}</td>
                <td>{clock(s.toi)}</td>
              </tr>
            ))}
        </tbody>
      </table>
      <table className="fx-table">
        <thead>
          <tr>
            <th>{t.short} goalies</th>
            <th>SA</th>
            <th>SV</th>
            <th>SV%</th>
            <th>xGA</th>
            <th>TOI</th>
          </tr>
        </thead>
        <tbody>
          {rows
            .filter((r) => r.p.position === "G" && r.s.toi)
            .map(({ p, s }) => (
              <tr key={p.id}>
                <td>{last(p.name)}</td>
                <td>{s.sa}</td>
                <td>{s.sa - s.ga}</td>
                <td>{percent(savePct(s))}</td>
                <td>{s.xga === null ? "—" : s.xga.toFixed(2)}</td>
                <td>{clock(s.toi)}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </>
  );
}
function Box({ state, setup }: { state: GameState; setup: MatchSetup }) {
  const list = ["Teams", setup.teams[1].short, setup.teams[0].short];
  const [tab, setTab] = useState(list[0]);
  return (
    <>
      <ScoreGrid state={state} setup={setup} />
      <Tabs label="Box score" list={list} value={tab} onChange={setTab} />
      {tab === "Teams" ? (
        <TeamStats state={state} setup={setup} />
      ) : (
        <PlayerLines state={state} setup={setup} side={tab === list[1] ? 1 : 0} />
      )}
    </>
  );
}
export function FinalDetails({ match }: { match: MatchController }) {
  const report = match.report!;
  const teams = match.setup.teams;
  const winner = decisionGoal(report);
  const name = (id?: string) =>
    teams.flatMap((t) => t.players).find((p) => p.id === id)?.name ?? "Unknown player";
  return (
    <div className="fx-final-details">
      {winner?.shootout && <strong>Shootout winner · {name(winner.event.player)}</strong>}
      {teams
        .slice()
        .reverse()
        .map((team) =>
          team.players.map((p) => {
            const line = report.final.players[p.id];
            return p.position === "G" && line && (line.toi || line.sa) ? (
              <div key={p.id}>
                <b>{team.short}</b> <span title={p.name}>{last(p.name)}</span> · {line.sa - line.ga}{" "}
                saves on {line.sa} shots
              </div>
            ) : null;
          }),
        )}
      {report.injuries.length ? (
        report.injuries.map((injury, i) => (
          <div key={i}>
            <b>Injury</b> {name(injury.player)} · {injury.description}
          </div>
        ))
      ) : (
        <div className="fx-muted">No injuries reported.</div>
      )}
    </div>
  );
}
/** Every goal so far, each a button that shows it again */
export function GoalList({ match, winner }: { match: MatchController; winner?: number }) {
  const { setup } = match,
    face = useFace(setup);
  const goals = match.events().filter((e) => e.type === "goal");
  const names = new Map(setup.teams.flatMap((t) => t.players.map((p) => [p.id, p] as const)));
  if (!goals.length)
    return (
      <p className="fx-muted">
        {match.over ? "No goals in regulation or overtime." : "No goals yet."}
      </p>
    );
  return (
    <ul>
      {goals.map((e) => (
        <li key={e.id}>
          <button onClick={() => match.watch(e)}>
            <span>
              {periodName(e.period, setup.rules.playoff)} {clock(e.clock)}
            </span>
            <b>{setup.teams[e.side === "home" ? 0 : 1].short}</b>
            {names.has(e.player!) && face(names.get(e.player!)!, 96)}
            <div>
              {names.get(e.player!)?.name}
              {winner === e.id && <strong> · Game winner</strong>}
              {e.assists?.length ? (
                <small>From {e.assists.map((a) => last(names.get(a)?.name)).join(" and ")}</small>
              ) : (
                <small>Unassisted</small>
              )}
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}
/** Between periods */
function Break({
  match,
  state,
  period,
  onCoach,
}: {
  match: MatchController;
  state: GameState;
  period: number;
  onCoach?: (section: CoachSection) => void;
}) {
  const { setup } = match;
  const title =
    period < 3
      ? `End of period ${period}`
      : period === 3
        ? "End of regulation"
        : period === 4
          ? "End of overtime"
          : `End of overtime ${period - 3}`;
  const next =
    period < 3
      ? `Period ${period + 1}`
      : period === 3
        ? "Overtime"
        : setup.rules.playoff
          ? `Overtime ${period - 2}`
          : "Shootout";
  return (
    <div className="mx-break mx-period-break" role="region" aria-label={title}>
      <header>
        <div>
          <h2>{title}</h2>
          <p>Next: {next}</p>
        </div>
        <div className="mx-break-actions">
          <button className="primary" autoFocus onClick={() => match.play(true)}>
            Resume
          </button>
          {onCoach && (
            <>
              <button onClick={() => onCoach("Lines")}>Change lines</button>
              <button onClick={() => onCoach("Systems")}>Systems</button>
            </>
          )}
        </div>
      </header>
      <div className="mx-break-grid">
        <section>
          <ScoreGrid state={state} setup={setup} />
          <h3>Goals</h3>
          <GoalList match={match} />
        </section>
        <div>
          <TeamStats state={state} setup={setup} short />
        </div>
      </div>
    </div>
  );
}
