import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { decisionGoal } from "../franchise/decisionGoal.mts";
import { periodsOf } from "../franchise/recap.mts";
import { Stars } from "../ui/Trophy";
import { FinalDetails, FinalScore, TeamStats, PlayerLines } from "../match/MatchCentre";
import type { MatchController } from "../match/controller.mts";
import { Moments } from "../match/Moments";
import { Reports, periodName } from "../analytics/charts";
import { clubName, clubOf, longDate } from "../franchise/core.mts";
import { feedback, type Note } from "../franchise/feedback.mts";
import { pressureNote } from "../franchise/pressureNote.mts";
import { finishText } from "../franchise/eras.mts";
import { clock } from "../franchise/records.mts";
import type { Game, League } from "../franchise/types.mts";
import { Grid, Panel, Top } from "../ui/Layout";
import { Crest, Empty, Tabs } from "../ui/parts";
import { Badge, PlayerList } from "../ui/PlayerCard";
import { Person } from "../ui/bits";
import { closeRecap, openClub, openSeries, back, go, reopen, replayGame } from "../ui/store";
import type { MatchEvent } from "../engine/contract.mts";

/** Loads a stored game and runs it to the end so every report can read it. */
export function useFinishedGame(gameId: string | null) {
  const [state, set] = useState<{ match: MatchController | null; error: string }>({
    match: null,
    error: "",
  });
  useEffect(() => {
    set({ match: null, error: "" });
    if (!gameId) return;
    let live = true,
      made: MatchController | undefined;
    reopen(gameId, { mode: "Instant" })
      .then(async (m) => {
        made = m;
        m.play(true);
        while (live && !m.report && !m.error) await new Promise((done) => setTimeout(done, 20));
        if (m.error) throw Error(m.error);
        m.time = m.seen = m.tape.end;
        if (live) set({ match: m, error: "" });
        else m.close();
      })
      .catch(
        (e) => live && set({ match: null, error: e instanceof Error ? e.message : String(e) }),
      );
    return () => {
      live = false;
      made?.close();
    };
  }, [gameId]);
  return state;
}
/** What stood out for the user's bench, each with the number it comes from */
function Feedback({ match, side }: { match: MatchController; side: "home" | "away" }) {
  const { good, bad } = useMemo(
    () => feedback(match.setup, match.tape.states, match.tape.events, side),
    [match, side],
  );
  const pressure = pressureNote(match.setup, match.report, side);
  const list = (title: string, notes: Note[], none: string) => (
    <Panel title={title}>
      {notes.length ? (
        <ul className="fx-notes">
          {notes.map((n) => (
            <li key={n.key}>
              {n.text}
              {n.look && notes === bad && (
                <button className="fx-name" onClick={() => go("Coaching", n.look)}>
                  Open {n.look === "Tactics" ? "systems" : n.look.toLowerCase()}
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{none}</Empty>
      )}
    </Panel>
  );
  const rows = pressure
    ? [2, Math.max(2, good.length), Math.max(2, bad.length)]
        .map((weight) => `minmax(0,${weight}fr)`)
        .join(" ")
    : "minmax(0,1fr) minmax(0,1fr)";
  return (
    <Grid rows={rows}>
      {pressure && (
        <Panel
          title={
            match.report?.pressureTrace?.adjustments?.some((row) => row.side === side)
              ? "Bench adjustments"
              : "Late pressure"
          }
        >
          {pressure}
        </Panel>
      )}
      {list("What worked", good, "Nothing stood out.")}
      {list("What did not", bad, "Nothing stood out.")}
    </Grid>
  );
}
export function GamePage({ l, game, news }: { l: League; game: Game; news?: () => void }) {
  const r = game.result!;
  const own = [game.home, game.away].includes(l.user);
  const { match, error } = useFinishedGame(own ? game.id : null);
  const winner = match?.report && decisionGoal(match.report);
  type ReportTab = "Summary" | "Moments" | "Box score" | "Analytics";
  const [tab, setTab] = useState<ReportTab>("Summary");
  const [analyticsOpened, setAnalyticsOpened] = useState(false);
  const [shotReplay, setShotReplay] = useState(false);
  const analytics = useRef<HTMLDivElement>(null);
  const returnButton = useRef<HTMLButtonElement>(null);
  const shotOrigin = useRef<HTMLElement | null>(null);
  const restoreFocus = useRef(false);
  function changeTab(next: ReportTab) {
    if (next === "Analytics") setAnalyticsOpened(true);
    if (next !== "Moments") setShotReplay(false);
    setTab(next);
  }
  function watchShot(event: MatchEvent) {
    const { activeElement } = document;
    shotOrigin.current =
      activeElement instanceof HTMLElement &&
      analytics.current?.contains(activeElement) &&
      activeElement.matches(".ax-shot-list button")
        ? activeElement
        : null;
    setShotReplay(true);
    setTab("Moments");
    match?.watch(event);
  }
  useLayoutEffect(() => {
    if (tab === "Moments" && shotReplay) returnButton.current?.focus();
    if (tab !== "Analytics" || !restoreFocus.current) return;
    restoreFocus.current = false;
    const target =
      shotOrigin.current ??
      analytics.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    target?.focus();
    shotOrigin.current = null;
  }, [tab, shotReplay]);
  // Always the end of the game, wherever a moment on the Moments tab has gone.
  const state = match?.report?.final;
  // The report and the recording list the same goals in the same order.
  const list = match?.tape.events.filter((e) => e.type === "goal") ?? [];
  const scored = list.length === r.goals.length ? list : [];
  return (
    <main className="work fx-page">
      <Top
        title={
          <span className="fx-final">
            <button
              className="fx-name"
              aria-label={"Open " + clubName(clubOf(l, game.away))}
              onClick={() => openClub(game.away)}
            >
              <Crest club={clubOf(l, game.away)} size={64} />
              {clubOf(l, game.away).short}
            </button>{" "}
            {r.score[1]},{" "}
            <button
              className="fx-name"
              aria-label={"Open " + clubName(clubOf(l, game.home))}
              onClick={() => openClub(game.home)}
            >
              {clubOf(l, game.home).short}
              <Crest club={clubOf(l, game.home)} size={64} />
            </button>{" "}
            {r.score[0]}
            {r.finish !== "REG" && ` (${finishText(r.finish)})`}
          </span>
        }
        note={`${longDate(game.date)}. ${r.preview ? `Played on the preview engine (${r.engine}).` : ""}`}
        tabs={
          own &&
          match && (
            <Tabs
              label="Game report"
              list={["Summary", "Moments", "Box score", "Analytics"] as const}
              value={tab}
              onChange={changeTab}
            />
          )
        }
      >
        {game.series && l.series.some((s) => s.id === game.series) && (
          <button onClick={() => openSeries(game.series!)}>Series</button>
        )}
        {news ? (
          <>
            <button onClick={news}>Team news</button>
            <button onClick={closeRecap}>Close</button>
          </>
        ) : (
          <button onClick={back}>Back</button>
        )}
        {tab === "Moments" && shotReplay && (
          <button
            ref={returnButton}
            onClick={() => {
              restoreFocus.current = true;
              changeTab("Analytics");
            }}
          >
            Back to shot map
          </button>
        )}
        {own && (
          <button
            className="primary"
            disabled={!match}
            aria-describedby={!match ? "replay-reason" : undefined}
            title={!match ? error || "Loading the recording" : undefined}
            data-watch-recording=""
            onClick={() => void replayGame(game)}
          >
            Watch the game
          </button>
        )}
      </Top>
      {(tab === "Summary" || !match) && (
        <Grid
          cols={
            match
              ? "minmax(0,1.3fr) minmax(0,1.1fr) minmax(0,1fr)"
              : "minmax(0,1.3fr) minmax(0,1fr)"
          }
        >
          <Grid rows="minmax(0,2fr) minmax(0,1fr)">
            <Panel title="Scoring">
              {r.goals.length ? (
                <table className="fx-table">
                  <tbody>
                    {r.goals.map((g, i) => (
                      <tr key={i}>
                        <td>
                          {scored[i] ? (
                            <button
                              className="fx-score"
                              title="Watch this goal"
                              onClick={() => {
                                setTab("Moments");
                                match!.watch(scored[i]);
                              }}
                            >
                              {periodName(g.period, !!game.series)} {clock(g.clock)}
                            </button>
                          ) : (
                            <>
                              {periodName(g.period, !!game.series)} {clock(g.clock)}
                            </>
                          )}
                        </td>
                        <td>
                          <span className="fx-club">
                            <Crest club={clubOf(l, g.clubId)} size={20} />
                            {clubOf(l, g.clubId).short}
                          </span>
                        </td>
                        <td data-text className="fx-scorer" style={{ whiteSpace: "normal" }}>
                          {l.players[g.player] && (
                            <Badge l={l} p={l.players[g.player]} size="small" />
                          )}
                          <Person l={l} id={g.player} />
                          {winner && !winner.shootout && winner.index === i && (
                            <strong> · Game winner</strong>
                          )}
                          <span className="fx-muted" style={{ display: "block" }}>
                            {g.assists.length ? "From " : "Unassisted"}
                            {g.assists.map((a, i) => (
                              <Fragment key={a}>
                                {i > 0 && ", "}
                                <Person l={l} id={a} />
                              </Fragment>
                            ))}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <Empty>No goals in regulation or overtime.</Empty>
              )}
            </Panel>
            <Panel title="Three stars">
              {r.stars.map((id, i) => (
                <div className="fx-starred" key={id}>
                  <Stars n={i + 1} />
                  {l.players[id] ? (
                    <PlayerList l={l} list={[l.players[id]]} />
                  ) : (
                    <Empty>Retired player</Empty>
                  )}
                </div>
              ))}
            </Panel>
          </Grid>
          <Panel title="Team statistics">
            <FinalScore
              periods={periodsOf(game)}
              score={r.score}
              clubs={[clubOf(l, game.home).short, clubOf(l, game.away).short]}
              onTeam={(i) => openClub(i ? game.away : game.home)}
            />
            {state && match ? (
              <>
                <FinalDetails match={match} />
                <TeamStats state={state} setup={match.setup} />
              </>
            ) : (
              <>
                <dl className="fx-facts">
                  {[1, 0].map((i) => (
                    <div key={i}>
                      <dt>{clubName(clubOf(l, i ? game.away : game.home))}</dt>
                      <dd>{r.shots[i]} shots</dd>
                    </div>
                  ))}
                </dl>
                {own ? (
                  <Empty>
                    <span id="replay-reason">{error || "Loading the full report."}</span>
                  </Empty>
                ) : (
                  <Empty>Full reports are kept for your own games.</Empty>
                )}
              </>
            )}
          </Panel>
          {match && <Feedback match={match} side={game.home === l.user ? "home" : "away"} />}
        </Grid>
      )}
      {tab === "Moments" && match && <Moments match={match} user={l.user} />}
      {tab === "Box score" && match && state && (
        <Grid cols="minmax(0,1fr) minmax(0,1fr)">
          {[1, 0].map((i) => (
            <Panel key={i} label={match.setup.teams[i].name}>
              <PlayerLines state={state} setup={match.setup} side={i as 0 | 1} />
            </Panel>
          ))}
        </Grid>
      )}
      {analyticsOpened && match && (
        <div className="fx-fill" ref={analytics} hidden={tab !== "Analytics"}>
          <Reports
            engine={match.engine}
            setup={match.setup}
            tape={match.tape}
            events={match.tape.events}
            until={match.tape.end}
            onEvent={watchShot}
          />
        </div>
      )}
    </main>
  );
}
