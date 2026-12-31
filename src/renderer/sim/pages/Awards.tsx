import { Fit } from "../ui/Fit";
import { useMemo, useState, type CSSProperties } from "react";
import { ageOf, clubName, clubOf, seasonLabel } from "../franchise/core.mts";
import { playoffMvpRule } from "../franchise/playoffRecap.mts";
import { blank, points, recordText, savePct, standings, threes } from "../franchise/records.mts";
import { awardRaces, type AwardRace } from "../franchise/season.mts";
import type { League, Player } from "../franchise/types.mts";
import { Person } from "../ui/bits";
import { Grid, Panel } from "../ui/Layout";
import { Badge, Portrait } from "../ui/PlayerCard";
import { Crest, Empty, Pick } from "../ui/parts";
import { celebrate, openPlayer, openPage } from "../ui/store";

/** The races that can have a leader before there is a champion, the biggest award first */
export const racesNow = (l: League) => {
  const list = awardRaces(l, undefined, true).filter((r) => r.name !== "Playoff MVP");
  return [...list].sort(
    (a, b) => +(b.name === "Most valuable player") - +(a.name === "Most valuable player"),
  );
};
function RaceValue({ value }: { value?: string }) {
  if (!value) return null;
  if (value === "No games" || value === "No shots faced") {
    return <small style={{ whiteSpace: "normal", textAlign: "right" }}>{value}</small>;
  }
  return <b>{value.split(" ")[0]}</b>;
}
const place = (race: AwardRace, id: string) => race.list.findIndex((x) => x.playerId === id) + 1;
const nth = (n: number) =>
  n + (n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th"));
/** How long a bar is. Save percentages lie so close together that a bar from zero shows nothing. */
function share(race: AwardRace, score: number) {
  const top = race.list[0].score,
    low = race.name === "Top goalie" ? 0.85 : 0;
  return top > low ? Math.max(4, (100 * (score - low)) / (top - low)) : 4;
}
/** Who is ahead for each award now, how close it is, and who won before */
export function Awards({ l }: { l: League }) {
  const races = useMemo(() => racesNow(l), [l]);
  const past = l.history.filter((h) => h.awards.length);
  // Between seasons the awards that were just given matter more than a race that is over.
  const [year, setYear] = useState(
    l.phase === "Draft" || l.phase === "Free agency" ? String(past[0]?.year ?? "now") : "now",
  );
  const [name, setName] = useState(races[0].name);
  const race = races.find((r) => r.name === name) ?? races[0];
  const season = past.find((h) => String(h.year) === year);
  return (
    <div className="fx-fill fx-awardsnight">
      {past.length > 0 && (
        <div className="fx-actions">
          <Pick
            label="Season"
            value={year}
            list={["now", ...past.map((h) => String(h.year))]}
            names={{
              now: `The race, ${seasonLabel(l.season)}`,
              ...Object.fromEntries(past.map((h) => [String(h.year), seasonLabel(h.year)])),
            }}
            onChange={setYear}
          />
          {/* Awards night is about the NHL. */}
          {season && !l.level && (
            <button onClick={() => celebrate({ kind: "awards", year: season.year })}>
              Awards night
            </button>
          )}
        </div>
      )}
      {season ? (
        <ul className="fx-winnerswall">
          {[...season.awards]
            .sort((a, b) => +/valuable|MVP/.test(b.name) - +/valuable|MVP/.test(a.name))
            .map((a) => {
              const p = l.players[a.playerId];
              return (
                <li key={a.name} style={spotOf(l, p)}>
                  {p && <Portrait l={l} p={p} size={200} />}
                  <div>
                    <span>{a.name}</span>
                    <strong>
                      <Person l={l} id={a.playerId} />
                    </strong>
                    <b>{a.value}</b>
                    {a.name === "Playoff MVP" && (
                      <small className="fx-mvp-rule">{playoffMvpRule(a.name2)}</small>
                    )}
                  </div>
                </li>
              );
            })}
        </ul>
      ) : (
        <Grid cols="minmax(15rem,0.8fr) minmax(0,1.5fr) minmax(0,1.25fr)">
          <div className="fx-racelist" role="group" aria-label="Awards">
            {races.map((r) => {
              const first = r.list[0] && l.players[r.list[0].playerId];
              return (
                <button key={r.name} aria-pressed={r === race} onClick={() => setName(r.name)}>
                  {first ? <Badge l={l} p={first} /> : <span className="fx-badge" />}
                  <span>
                    <strong>{r.name}</strong>
                    <small>{first ? first.name : "Not enough games yet"}</small>
                  </span>
                  <RaceValue value={r.list[0]?.value} />
                </button>
              );
            })}
          </div>
          <Leader l={l} race={race} />
          <Panel title="The chase">
            {race.list.length > 1 ? (
              <ol className="fx-chase" key={race.name}>
                {race.list.slice(0, 10).map((x, i) => {
                  const p = l.players[x.playerId];
                  return (
                    <li key={x.playerId} data-mine={p.clubId === l.user || undefined}>
                      <button
                        onClick={() => openPlayer(p.id)}
                        style={
                          { "--share": share(race, x.score) + "%", "--at": i } as CSSProperties
                        }
                      >
                        <em>{i + 1}</em>
                        <Badge l={l} p={p} />
                        <span>
                          <strong>{p.name}</strong>
                          <small>
                            {p.clubId ? clubOf(l, p.clubId).short : "No club"}
                            {race.name === "Most valuable player" &&
                              p.clubId &&
                              `, ${nth(standings(l).findIndex((r) => r.clubId === p.clubId) + 1)} in the league`}
                          </small>
                        </span>
                        <b>{x.value}</b>
                      </button>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <Empty>
                {race.name === "Top goalie"
                  ? "The race shows active goalies as soon as the season opens."
                  : "The race starts with the first games."}
              </Empty>
            )}
          </Panel>
        </Grid>
      )}
    </div>
  );
}
const spotOf = (l: League, p: Player | undefined) =>
  ({ "--spot": p?.clubId ? clubOf(l, p.clubId).field : "#24384f" }) as CSSProperties;
function Leader({ l, race }: { l: League; race: AwardRace }) {
  const [first, second] = race.list;
  if (!first)
    return (
      <Panel title={race.name}>
        <Empty>
          {race.name === "Top goalie"
            ? "No goalies are on an active roster."
            : "The race starts with the first games."}
        </Empty>
      </Panel>
    );
  const p = l.players[first.playerId],
    s = l.stats[p.id] ?? blank(l.season, false, p.clubId!),
    club = p.clubId ? clubOf(l, p.clubId) : null,
    row = club && standings(l).find((r) => r.clubId === club.id);
  const own = race.list.filter((x) => l.players[x.playerId].clubId === l.user).slice(0, 3);
  const gap =
    second && race.name !== "Most valuable player" && race.name !== "Top goalie"
      ? first.score - second.score
      : null;
  const facts: [string, string | number][] =
    p.position === "G"
      ? [
          ["Games", s.gp],
          ["Wins", s.w],
          ["Save percentage", threes(savePct(s))],
          ["Shutouts", s.so],
        ]
      : [
          ["Games", s.gp],
          ["Goals", s.g],
          ["Assists", s.a],
          ["Points", points(s)],
        ];
  return (
    <section
      className="fx-leader"
      key={race.name + p.id}
      style={spotOf(l, p)}
      aria-label={race.name}
    >
      {club && <Crest club={club} size={420} />}
      <Portrait l={l} p={p} size={340} />
      <div>
        <span>{race.name}</span>
        <h2>
          <button className="fx-name" onClick={() => openPlayer(p.id)}>
            {p.name}
          </button>
        </h2>
        <p>
          {club ? clubName(club) : "No club"}
          {row && `, ${recordText(row)}`}. Age {ageOf(l, p)}.
          {gap !== null &&
            (gap ? ` Leads by ${gap}.` : ` Level with ${l.players[second.playerId].name}.`)}
        </p>
        {race.name === "Top goalie" && s.gp < l.config.games * 0.4 && (
          <p>Early results. Award eligibility starts at {Math.ceil(l.config.games * 0.4)} games.</p>
        )}
        <dl>
          {facts.map(([k, v]) => (
            <div key={k}>
              <dd>{v}</dd>
              <dt>{k}</dt>
            </div>
          ))}
        </dl>
        {own.length > 0 && (
          <p className="fx-ownrace">
            Your best:{" "}
            {own
              .map((x) => `${l.players[x.playerId].name} (${nth(place(race, x.playerId))})`)
              .join(", ")}
          </p>
        )}
      </div>
    </section>
  );
}
/** The races on Home: who leads, and where the user's best player is */
export function RaceList({ l }: { l: League }) {
  const races = useMemo(() => racesNow(l), [l]);
  if (!races.some((r) => r.list.length))
    return <Empty>The races start with the first games.</Empty>;
  return (
    <Fit as="ul" className="fx-minis fx-races">
      {races.map((r) => {
        const first = r.list[0];
        const p = first && l.players[first.playerId];
        const mine = r.list.find((x) => l.players[x.playerId].clubId === l.user);
        return (
          <li key={r.name} data-mine={(p && p.clubId === l.user) || undefined}>
            <button onClick={() => openPage("League", "Awards", l.level)}>
              {p ? <Badge l={l} p={p} /> : <span className="fx-badge" />}
              <span>
                <strong>{p ? p.name : "Not enough games yet"}</strong>
                <small>
                  {r.name}
                  {mine && mine !== first && place(r, mine.playerId) <= 20
                    ? `. ${l.players[mine.playerId].name.split(" ").at(-1)} is ${nth(place(r, mine.playerId))}`
                    : ""}
                </small>
              </span>
              <RaceValue value={first?.value} />
            </button>
          </li>
        );
      })}
    </Fit>
  );
}
