import {
  clincher,
  clubSeries,
  playoffMvpRule,
  playoffScorers,
} from "../franchise/playoffRecap.mts";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { clubName, clubOf, seasonLabel } from "../franchise/core.mts";
import { points, recordText } from "../franchise/records.mts";
import { roundName } from "../franchise/season.mts";
import type { League, Season } from "../franchise/types.mts";
import { ClubCell } from "../ui/bits";
import { Grid, Panel } from "../ui/Layout";
import { PlayerList, Portrait } from "../ui/PlayerCard";
import { TrophyArt } from "../ui/Trophy";
import { Crest, Empty, Tabs } from "../ui/parts";
import { celebrate, openClub, openPlayer } from "../ui/store";

const views = ["The league", "Your club"] as const;
const nth = (n: number) =>
  n + (n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th"));
/** The end of the playoffs: who won, who was best, and how every series went. For every career. */
export function Crown({ l, close, more }: { l: League; close: () => void; more: () => void }) {
  const [view, setView] = useState<(typeof views)[number]>("The league");
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => head.current?.focus({ preventScroll: true }), []);
  const h = l.history[0],
    club = clubOf(l, h.champion),
    final = h.series?.find(
      (s) =>
        s.clubs.includes(h.champion) &&
        s.clubs.includes(h.runnerUp) &&
        s.round === Math.max(...h.series!.map((x) => x.round)),
    );
  const award = h.awards.find((a) => a.name === "Playoff MVP"),
    mvp = award && l.players[award.playerId];
  return (
    <main className="work fx-page fx-crown">
      <section
        className="fx-crown-hero"
        style={{ "--spot": club.field } as CSSProperties}
        aria-label="Champions"
      >
        <Crest club={club} size={340} />
        <TrophyArt l={l} trophy={{ kind: l.level ? "bowl" : "cup", name: "champions" }} />
        <div>
          <span>
            {seasonLabel(h.year)} {l.level && "AHL "}champions
          </span>
          <h1 ref={head} tabIndex={-1}>
            {clubName(club)}
          </h1>
          <p>
            {final
              ? `Beat ${clubName(clubOf(l, h.runnerUp))} ${Math.max(...final.wins)}–${Math.min(...final.wins)} in the final.`
              : `Beat ${clubName(clubOf(l, h.runnerUp))} in the final.`}
          </p>
          <div className="fx-actions">
            {h.awards.length > 0 && !l.level && (
              <button
                className="primary"
                onClick={() => {
                  close();
                  celebrate({ kind: "awards", year: h.year });
                }}
              >
                Awards night
              </button>
            )}
            <button onClick={close}>Close</button>
            <button onClick={more}>What happened to your club</button>
            <button onClick={() => openClub(club.id)}>Open {club.nickname}</button>
          </div>
        </div>
        {mvp && (
          <button className="fx-crown-mvp" onClick={() => openPlayer(mvp.id)}>
            <Portrait l={l} p={mvp} size={340} />
            <span>
              <small>Playoff MVP</small>
              <strong>{mvp.name}</strong>
              <b>{award.value}</b>
              <span className="fx-mvp-rule">{playoffMvpRule(award.name2)}</span>
            </span>
          </button>
        )}
      </section>
      <Tabs label="Playoffs recap" list={views} value={view} onChange={setView} />
      {view === "The league" ? <LeagueWide l={l} h={h} /> : <Own l={l} h={h} />}
    </main>
  );
}
function Decider({
  l,
  h,
  series,
}: {
  l: League;
  h: Season;
  series: NonNullable<Season["series"]>[number];
}) {
  const game = clincher(l, h, series);
  if (!game) return null;
  return (
    <small style={{ gridColumn: "1 / -1", gridRow: 2, justifySelf: "center" }}>
      Game {game.n} · {clubOf(l, game.winner).short} {game.goals}–{game.against}
      {game.finish !== "REG" && " " + game.finish}
    </small>
  );
}
function LeagueWide({ l, h }: { l: League; h: Season }) {
  const best = playoffScorers(l, h);
  const rounds = [...new Set(h.series?.map((s) => s.round))].sort((a, b) => b - a);
  return (
    <Grid cols="minmax(0,2.3fr) minmax(0,1fr)">
      <Panel title="Every series">
        {rounds.length ? (
          <div className="fx-crown-rounds">
            {rounds.map((round) => (
              <section key={round}>
                <h3>{roundName(l, round)}</h3>
                {h
                  .series!.filter((s) => s.round === round)
                  .map((s) => {
                    const [w, x] = s.wins[0] > s.wins[1] ? [0, 1] : [1, 0];
                    return (
                      <p key={s.clubs.join()} data-mine={s.clubs.includes(l.user) || undefined}>
                        <ClubCell l={l} id={s.clubs[w]} />
                        <b>
                          {s.wins[w]}–{s.wins[x]}
                        </b>
                        <Decider l={l} h={h} series={s} />
                        <ClubCell l={l} id={s.clubs[x]} />
                      </p>
                    );
                  })}
              </section>
            ))}
          </div>
        ) : (
          <Empty>The series were not kept for this season.</Empty>
        )}
      </Panel>
      <Panel title="Leading playoff scorers">
        {best.length ? (
          <PlayerList l={l} list={best} spread note={(p) => points(l.playoffStats[p.id])} />
        ) : (
          <Empty>No playoff scoring records are available for this season.</Empty>
        )}
      </Panel>
    </Grid>
  );
}
function Own({ l, h }: { l: League; h: Season }) {
  const mine = clubSeries(l, h),
    at = h.standings.findIndex((r) => r.clubId === l.user),
    row = h.standings[at],
    best = playoffScorers(l, h, l.user);
  return (
    <Grid cols="minmax(0,1.4fr) minmax(0,1fr)">
      <Panel title={h.champion === l.user ? "You are the champions" : clubName(clubOf(l, l.user))}>
        {row && (
          <p>
            {recordText(row)}, {row.pts} points. {nth(at + 1)} of {h.standings.length} in the
            league.
          </p>
        )}
        {!mine ? (
          <Empty>Your series results were not kept for this season.</Empty>
        ) : mine.length ? (
          <div className="fx-crown-rounds" data-own>
            {mine.map((s) => {
              const i = s.clubs.indexOf(l.user),
                won = s.wins[i] > s.wins[1 - i];
              return (
                <section key={s.round}>
                  <h3>{roundName(l, s.round)}</h3>
                  <p>
                    <strong data-outcome={won ? "W" : "L"}>{won ? "Won" : "Lost"}</strong>
                    <b>
                      {s.wins[i]}–{s.wins[1 - i]}
                    </b>
                    <Decider l={l} h={h} series={s} />
                    <ClubCell l={l} id={s.clubs[1 - i]} full />
                  </p>
                </section>
              );
            })}
          </div>
        ) : (
          <Empty>
            {l.level
              ? "Your affiliate missed the playoffs."
              : "Your club missed the playoffs. The draft comes next."}
          </Empty>
        )}
      </Panel>
      <Panel title="Your playoff scorers">
        {best.length ? (
          <PlayerList l={l} list={best} spread note={(p) => points(l.playoffStats[p.id])} />
        ) : (
          <Empty>No playoff scoring records are available for your club.</Empty>
        )}
      </Panel>
    </Grid>
  );
}
