import type { CSSProperties, ReactNode } from "react";
import { available, clubName, clubOf, longDate, roster, shortDate } from "../franchise/core.mts";
import { duels, likelyGoalie, meetings, recordNow, type Duel } from "../franchise/preview.mts";
import { percent, points, recordText, threes } from "../franchise/records.mts";
import { linesNow, stageOf } from "../franchise/season.mts";
import { backText } from "../franchise/medical.mts";
import type { Game, League, Player } from "../franchise/types.mts";
import { Form, PlayerList, Badge, Portrait } from "../ui/PlayerCard";
import { Grid, Panel } from "../ui/Layout";
import { Crest, Empty, Versus } from "../ui/parts";
import { back, openClub, openGame, openPlayer } from "../ui/store";

/** Both clubs across the page, with whatever belongs between them */
export function Matchup({
  l,
  g,
  children,
  faces,
}: {
  l: League;
  g: Pick<Game, "home" | "away">;
  /** The leading player of each club beside its crest */
  faces?: boolean;
  children: ReactNode;
}) {
  const stars = faces ? duels(l, g.away, g.home)[0] : undefined;
  return (
    <section
      className="fx-hero"
      data-faces={!!stars || undefined}
      aria-label={`${clubName(clubOf(l, g.away))} at ${clubName(clubOf(l, g.home))}`}
      style={
        {
          "--away": clubOf(l, g.away).field,
          "--home": clubOf(l, g.home).field,
        } as CSSProperties
      }
    >
      {[g.away, g.home].map((id, i) => {
        const c = clubOf(l, id),
          r = recordNow(l, id, false);
        return (
          <div key={id} className={i ? "home-side" : "away-side"}>
            {stars && (
              <button
                className="fx-hero-star"
                aria-label={`${stars.sides[i].p.name}, ${stars.label}`}
                title={`${stars.sides[i].p.name}, ${shown(stars, stars.sides[i].value)}. ${stars.label}`}
                onClick={() => openPlayer(stars.sides[i].p.id)}
              >
                <Portrait l={l} p={stars.sides[i].p} size={340} />
              </button>
            )}
            <Crest club={c} size={260} />
            <div>
              <span>{c.city}</span>
              <button
                className="fx-name"
                id={"matchup-" + id}
                aria-label={"Open " + clubName(c)}
                onClick={() => openClub(id)}
              >
                {c.nickname}
              </button>
              <p>
                <b>{recordText(r)}</b> <span>{r.pts} points</span>
                <Form l={l} id={id} list={r.form} />
              </p>
            </div>
          </div>
        );
      })}
      <div className="fx-hero-center">{children}</div>
    </section>
  );
}
const shown = (d: Duel, value: number) => (d.kind === "rate" ? threes(value) : value);
/** The leaders of both clubs against each other */
export function WhoToWatch({ l, away, home }: { l: League; away: string; home: string }) {
  const list = duels(l, away, home);
  if (!list.length) return <Empty>Neither club can dress a lineup right now.</Empty>;
  return (
    <ul className="fx-duels">
      {list.map((d) => (
        <li key={d.label}>
          {d.sides.map(({ p, value }, i) => (
            <button key={i} onClick={() => openPlayer(p.id)} data-side={i ? "home" : "away"}>
              <Badge l={l} p={p} />
              <span>
                <b>{shown(d, value)}</b>
                {p.name}
              </span>
            </button>
          ))}
          <small>{d.label}</small>
        </li>
      ))}
    </ul>
  );
}
/** A game that has not been played yet */
export function PreviewPage({ l, game: g }: { l: League; game: Game }) {
  const sides = [g.away, g.home] as const;
  const rows = sides.map((id) => recordNow(l, id, false));
  const colors = sides.map((id) => clubOf(l, id).field) as [string, string];
  const goalies = sides.map((id) => likelyGoalie(l, id, g));
  const before = meetings(l, g);
  const per = (v: number, i: number) => (rows[i].gp ? v / rows[i].gp : null);
  const why = (p: Player) =>
    p.injury
      ? `Back ${backText(l, p)}`
      : p.suspension
        ? `Suspended, ${p.suspension.games} left`
        : "On waivers";
  return (
    <main className="work fx-page">
      <h1 className="sr-only">
        {clubName(clubOf(l, g.away))} at {clubName(clubOf(l, g.home))}
      </h1>
      <Matchup l={l} g={g} faces>
        <strong>{g.date === l.date ? "Tonight" : shortDate(g.date)}</strong>
        <span>{stageOf(l, g)}</span>
        <button onClick={back}>Back</button>
      </Matchup>
      <Grid cols="minmax(0,1.3fr) minmax(0,1fr) minmax(0,1fr)">
        <Panel title="Who to watch">
          <WhoToWatch l={l} away={g.away} home={g.home} />
        </Panel>
        <Panel title="This season">
          <Versus label="Points" a={rows[0].pts} b={rows[1].pts} colors={colors} />
          {(
            [
              ["Goals a game", rows.map((r, i) => per(r.gf, i))],
              ["Goals against a game", rows.map((r, i) => per(r.ga, i))],
            ] as const
          ).map(([label, [a, b]]) => (
            <Versus
              key={label}
              label={label}
              a={a}
              b={b}
              colors={colors}
              show={(v) => v.toFixed(2)}
            />
          ))}
          <Versus
            label="Points percentage"
            a={rows[0].gp ? rows[0].pts / rows[0].gp / 2 : null}
            b={rows[1].gp ? rows[1].pts / rows[1].gp / 2 : null}
            colors={colors}
            show={(v) => percent(v)}
          />
          <h3>Expected in goal</h3>
          <PlayerList l={l} list={goalies.filter((p): p is Player => !!p)} />
          <h3>Earlier this season</h3>
          {before.length ? (
            <ul className="fx-list">
              {before.map((x) => (
                <li key={x.id}>
                  <Crest club={clubOf(l, x.away)} size={28} />
                  <Crest club={clubOf(l, x.home)} size={28} />
                  <button
                    className="fx-score"
                    title="Open the report"
                    onClick={() => openGame(x.id)}
                  >
                    {clubOf(l, x.away).short} {x.result!.score[1]}, {clubOf(l, x.home).short}{" "}
                    {x.result!.score[0]}
                  </button>
                  <span className="fx-muted">{shortDate(x.date)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>They have not met yet.</Empty>
          )}
        </Panel>
        <Panel title="Not playing">
          {sides.map((id) => {
            const out = roster(l, id).filter((p) => !available(l, p));
            const stats = linesNow(l, id);
            out.sort(
              (a, b) =>
                (stats[b.id] ? points(stats[b.id]) : 0) - (stats[a.id] ? points(stats[a.id]) : 0),
            );
            return (
              <div key={id}>
                <h3>{clubName(clubOf(l, id))}</h3>
                {out.length ? (
                  <PlayerList l={l} list={out} note={why} />
                ) : (
                  <Empty>Everyone can play.</Empty>
                )}
              </div>
            );
          })}
          <p className="fx-muted">
            As things are on {longDate(l.date)}. Injuries and lines can change before the game.
          </p>
        </Panel>
      </Grid>
    </main>
  );
}
