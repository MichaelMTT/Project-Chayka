import { useEffect, useMemo, useState } from "react";
import { ScoreGrid, TeamStats, PlayerLines } from "../match/MatchCentre";
import type { MatchController } from "../match/controller.mts";
import { Moments } from "../match/Moments";
import { Reports, periodName } from "../analytics/charts";
import { clubName, clubOf, longDate } from "../franchise/core.mts";
import { feedback, type Note } from "../franchise/feedback.mts";
import { clock } from "../franchise/records.mts";
import type { Game, League } from "../franchise/types.mts";
import { Crest, Empty, Tabs } from "../ui/parts";
import { back, go, openPlayer, reopen, replayGame, useFranchise } from "../ui/store";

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
  const list = (title: string, notes: Note[], none: string) => (
    <section>
      <h2>{title}</h2>
      {notes.length ? (
        <ul className="fx-notes">
          {notes.map((n) => (
            <li key={n.key}>
              {n.text}
              {n.look && notes === bad && (
                <button className="fx-name" onClick={() => go("Roster", n.look)}>
                  Open {n.look.toLowerCase()}
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{none}</Empty>
      )}
    </section>
  );
  return (
    <div className="fx-columns">
      {list("What worked", good, "Nothing stood out.")}
      {list("What did not", bad, "Nothing stood out.")}
    </div>
  );
}
export function GamePage({ l, game }: { l: League; game: Game }) {
  const r = game.result!;
  const own = [game.home, game.away].includes(l.user);
  const { match, error } = useFinishedGame(own ? game.id : null);
  const [tab, setTab] = useState<"Summary" | "Moments" | "Players" | "Analytics">("Summary");
  // Always the end of the game, wherever a moment on the Moments tab has gone.
  const state = match?.tape.state(match.tape.end);
  return (
    <main className="work fx-page">
      <div className="fx-actions">
        <button onClick={back}>Back</button>
        {own && (
          <button className="primary" disabled={!match} onClick={() => void replayGame(game)}>
            Watch the game
          </button>
        )}
      </div>
      <h1>
        {clubOf(l, game.away).short} {r.score[1]}, {clubOf(l, game.home).short} {r.score[0]}
        {r.finish !== "REG" && ` (${r.finish})`}
      </h1>
      <p className="fx-muted">
        {longDate(game.date)}.{" "}
        {r.preview ? `Played on the preview engine (${r.engine}).` : `Engine: ${r.engine}.`}
      </p>
      {own && match && (
        <Tabs
          label="Game report"
          list={["Summary", "Moments", "Players", "Analytics"] as const}
          value={tab}
          onChange={setTab}
        />
      )}
      {tab === "Summary" && match && (
        <Feedback match={match} side={game.home === l.user ? "home" : "away"} />
      )}
      {(tab === "Summary" || !match) && (
        <div className="fx-columns">
          <section>
            <h2>Scoring</h2>
            {r.goals.length ? (
              <table className="fx-table">
                <tbody>
                  {r.goals.map((g, i) => (
                    <tr key={i}>
                      <td>
                        {periodName(g.period, !!game.series)} {clock(g.clock)}
                      </td>
                      <td>
                        <span className="fx-club">
                          <Crest club={clubOf(l, g.clubId)} size={20} />
                          {clubOf(l, g.clubId).short}
                        </span>
                      </td>
                      <td data-text>
                        <button
                          className="fx-name"
                          disabled={!l.players[g.player]}
                          onClick={() => openPlayer(g.player)}
                        >
                          {l.players[g.player]?.name ?? "Retired player"}
                        </button>
                        <span className="fx-muted">
                          {g.assists.length
                            ? " from " +
                              g.assists
                                .map((a) => l.players[a]?.name ?? "retired player")
                                .join(", ")
                            : " unassisted"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty>No goals in regulation or overtime.</Empty>
            )}
            <h3>Three stars</h3>
            <ol className="fx-list">
              {r.stars.map((id) => (
                <li key={id}>{l.players[id]?.name ?? "Retired player"}</li>
              ))}
            </ol>
          </section>
          <section>
            <h2>Team statistics</h2>
            {state && match ? (
              <>
                <ScoreGrid state={state} setup={match.setup} />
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
                  <Empty>{error || "Loading the full report."}</Empty>
                ) : (
                  <Empty>Full reports are kept for your own games.</Empty>
                )}
              </>
            )}
          </section>
        </div>
      )}
      {tab === "Moments" && match && <Moments match={match} user={l.user} />}
      {tab === "Players" && match && state && (
        <div className="fx-columns">
          {[1, 0].map((i) => (
            <section key={i}>
              <PlayerLines state={state} setup={match.setup} side={i as 0 | 1} />
            </section>
          ))}
        </div>
      )}
      {tab === "Analytics" && match && (
        <Reports
          setup={match.setup}
          tape={match.tape}
          events={match.tape.events}
          until={match.tape.end}
        />
      )}
    </main>
  );
}
