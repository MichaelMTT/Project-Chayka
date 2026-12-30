import { useState } from "react";
import { clubName, clubOf, overall, seasonLabel } from "../franchise/core.mts";
import {
  decideNumber,
  JUDGE_AFTER,
  oldDrafts,
  recordKeys,
  recordNames,
  redraft,
  rivalries,
  type Redrafted,
  type Rivalry,
} from "../franchise/legacy.mts";
import { recordText } from "../franchise/records.mts";
import { awardsNow, roundName } from "../franchise/season.mts";
import type { League, RecordMark, Season } from "../franchise/types.mts";
import { ClubCell, nameCol, Person } from "../ui/bits";
import { Grid, Panel } from "../ui/Layout";
import { Badge } from "../ui/PlayerCard";
import { Crest, Empty, Pick, Tabs } from "../ui/parts";
import { act } from "../ui/store";
import { Table } from "../ui/Table";
import { PastTrades } from "./PastTrades";

const views = [
  "Seasons",
  "Trades",
  "Records",
  "Retired numbers",
  "Old drafts",
  "Rivalries",
] as const;
export function History({ l }: { l: League }) {
  const [view, setView] = useState<(typeof views)[number]>(
    !l.level && l.legacy?.numbers.some((n) => n.open) ? "Retired numbers" : "Seasons",
  );
  return (
    <div className="fx-fill">
      {/* The other books are kept for the NHL only. */}
      {!l.level && <Tabs label="History" list={views} value={view} onChange={setView} />}
      {view === "Seasons" && <Seasons l={l} />}
      {view === "Trades" && <PastTrades l={l} />}
      {view === "Records" && <Records l={l} />}
      {view === "Retired numbers" && <Numbers l={l} />}
      {view === "Old drafts" && <Drafts l={l} />}
      {view === "Rivalries" && <Rivals l={l} />}
    </div>
  );
}
const ClubPick = ({
  l,
  value,
  onChange,
}: {
  l: League;
  value: string;
  onChange: (v: string) => void;
}) => (
  <Pick
    label="Club"
    value={value}
    list={[...l.clubs].sort((a, b) => clubName(a).localeCompare(clubName(b))).map((c) => c.id)}
    names={Object.fromEntries(l.clubs.map((c) => [c.id, clubName(c)]))}
    onChange={onChange}
  />
);

function Seasons({ l }: { l: League }) {
  const [year, setYear] = useState(String(l.history[0]?.year ?? ""));
  if (!l.history.length) {
    const now = awardsNow(l);
    return (
      <Panel
        title={`Awards if the season ended today, ${seasonLabel(l.season)}`}
        className="fx-fill"
      >
        {now.length ? (
          <Awards l={l} list={now} />
        ) : (
          <Empty>The race for the awards starts with the first games.</Empty>
        )}
      </Panel>
    );
  }
  const h = l.history.find((x) => String(x.year) === year) ?? l.history[0];
  return (
    <div className="fx-fill">
      <div className="fx-actions">
        <Pick
          label="Season"
          value={String(h.year)}
          list={l.history.map((x) => String(x.year))}
          names={Object.fromEntries(l.history.map((x) => [String(x.year), seasonLabel(x.year)]))}
          onChange={setYear}
        />
      </div>
      <OneSeason l={l} h={h} />
    </div>
  );
}
function Awards({ l, list }: { l: League; list: Season["awards"] }) {
  return (
    <ul className="fx-awards fx-spread">
      {list.map((a) => (
        <li key={a.name}>
          {l.players[a.playerId] ? (
            <Badge l={l} p={l.players[a.playerId]} size="big" />
          ) : (
            <span className="fx-badge" data-big />
          )}
          <span>
            <small className="fx-muted">{a.name}</small>
            <Person l={l} id={a.playerId} />
          </span>
          <b>{a.value}</b>
        </li>
      ))}
    </ul>
  );
}
function OneSeason({ l, h }: { l: League; h: Season }) {
  const own = h.standings.findIndex((r) => r.clubId === l.user);
  return (
    <div className="fx-fill">
      <div className="fx-champion">
        <Crest club={clubOf(l, h.champion)} size={64} />
        <div>
          <strong>{clubName(clubOf(l, h.champion))}</strong>
          <span>Champions. Beat {clubName(clubOf(l, h.runnerUp))}</span>
          <span className="fx-muted">
            Best record: {clubName(clubOf(l, h.best.clubId))}, {h.best.pts} points.
            {own >= 0 &&
              ` Your club: ${recordText(h.standings[own])}, ${h.standings[own].pts} points, place ${own + 1}.`}
          </span>
        </div>
      </div>
      <Grid
        cols="minmax(0,1.15fr) minmax(0,1fr) minmax(0,1fr)"
        rows="minmax(0,1.3fr) minmax(0,1fr)"
      >
        <Panel title="Awards">
          <Awards l={l} list={h.awards} />
        </Panel>
        <Panel title="Leading scorers">
          {h.leaders ? (
            <table className="fx-table fx-spread fx-season-scorers">
              <tbody>
                {h.leaders.map((p) => (
                  <tr key={p.id}>
                    <td data-text>
                      <Person l={l} id={p.id} name={p.name} />
                    </td>
                    <td data-text>
                      <ClubCell l={l} id={p.clubId} />
                    </td>
                    <td>
                      {p.g}&nbsp;G, {p.a}&nbsp;A, {p.g + p.a}&nbsp;points
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>Not kept for this season.</Empty>
          )}
        </Panel>
        <Panel title="Playoffs" className="fx-wide">
          {h.series?.length ? (
            <div className="fx-rounds">
              {[...new Set(h.series.map((s) => s.round))].map((round) => (
                <section key={round}>
                  <h3>{roundName(l, round)}</h3>
                  {h
                    .series!.filter((s) => s.round === round)
                    .map((s) => {
                      const [w, x] = s.wins[0] > s.wins[1] ? [0, 1] : [1, 0];
                      return (
                        <p key={s.clubs.join()}>
                          <ClubCell l={l} id={s.clubs[w]} />
                          <span className="fx-muted">
                            {s.wins[w]}–{s.wins[x]} against {clubOf(l, s.clubs[x]).short}
                          </span>
                        </p>
                      );
                    })}
                </section>
              ))}
            </div>
          ) : (
            <Empty>Not kept for this season.</Empty>
          )}
        </Panel>
        <Panel title="Standings" className="fx-tall">
          <Table
            label="Final standings"
            rows={h.standings.map((r, i) => ({ ...r, rank: i + 1 }))}
            id={(r) => r.clubId}
            selected={(r) => r.clubId === l.user}
            cols={[
              { key: "rank", label: "#", value: (r) => -r.rank, show: (r) => r.rank },
              {
                key: "club",
                label: "Club",
                text: true,
                value: (r) => clubName(clubOf(l, r.clubId)),
                show: (r) => <ClubCell l={l} id={r.clubId} />,
              },
              { key: "rec", label: "Record", value: (r) => r.w, show: (r) => recordText(r) },
              { key: "pts", label: "PTS", value: (r) => r.pts },
              { key: "gf", label: "GF", value: (r) => r.gf },
              { key: "ga", label: "GA", value: (r) => r.ga },
            ]}
          />
        </Panel>
      </Grid>
    </div>
  );
}

function Records({ l }: { l: League }) {
  const [club, setClub] = useState(l.user);
  const book = l.legacy?.records[club];
  const list = (kind: "season" | "career", marks: RecordMark[]) =>
    marks.map((m) => (
      <tr key={m.id + m.to}>
        <td>{m.value}</td>
        <td data-text>
          <Person l={l} id={m.id} name={m.name} />
        </td>
        <td>
          {kind === "season" || m.from === m.to
            ? seasonLabel(m.to)
            : `${seasonLabel(m.from)} to ${seasonLabel(m.to)}`}
        </td>
      </tr>
    ));
  return (
    <div className="fx-fill">
      <div className="fx-actions">
        <ClubPick l={l} value={club} onChange={setClub} />
        <span className="fx-muted">
          Regular season, since this career began. Only what a player did for this club counts.
        </span>
      </div>
      {!book ? (
        <Empty>Records appear here after the first season.</Empty>
      ) : (
        <Grid cols="minmax(0,1fr) minmax(0,1fr)">
          {(["season", "career"] as const).map((kind) => (
            <Panel key={kind} title={kind === "season" ? "In one season" : "In all seasons"}>
              <div className="fx-records">
                {recordKeys
                  .filter((k) => book[kind][k]?.length)
                  .map((k) => (
                    <div key={k}>
                      <h3>{recordNames[k]}</h3>
                      <table className="fx-table">
                        <tbody>{list(kind, book[kind][k]!)}</tbody>
                      </table>
                    </div>
                  ))}
              </div>
            </Panel>
          ))}
        </Grid>
      )}
    </div>
  );
}

function Numbers({ l }: { l: League }) {
  const all = l.legacy?.numbers ?? [],
    open = all.filter((n) => n.open);
  return (
    <div className="fx-fill">
      {open.map((n) => (
        <section key={n.id} className="fx-decide">
          <p>
            <strong>
              Retire number {n.number} for {n.name}?
            </strong>{" "}
            {n.name} played for you from {seasonLabel(n.from)} to {seasonLabel(n.to)}. Nobody at
            your club could wear it again.
          </p>
          <div className="fx-actions">
            <button
              className="primary"
              onClick={() =>
                act((x) => decideNumber(x, n.id, true), `Number ${n.number} is retired.`)
              }
            >
              Retire it
            </button>
            <button onClick={() => act((x) => decideNumber(x, n.id, false))}>Keep it in use</button>
          </div>
        </section>
      ))}
      <Table
        label="Retired numbers"
        rows={all.filter((n) => !n.open)}
        id={(n) => n.clubId + n.number}
        sort={{ key: "to", dir: -1 }}
        empty="No club has retired a number yet. It happens when a star with many seasons for one club stops."
        cols={[
          { key: "no", label: "#", value: (n) => n.number },
          {
            key: "name",
            label: "Player",
            text: true,
            value: (n) => n.name,
            show: (n) => <Person l={l} id={n.id} name={n.name} />,
          },
          {
            key: "club",
            label: "Club",
            text: true,
            value: (n) => clubName(clubOf(l, n.clubId)),
            show: (n) => <ClubCell l={l} id={n.clubId} />,
          },
          { key: "from", label: "From", value: (n) => n.from, show: (n) => seasonLabel(n.from) },
          { key: "to", label: "To", value: (n) => n.to, show: (n) => seasonLabel(n.to) },
        ]}
      />
    </div>
  );
}

function Drafts({ l }: { l: League }) {
  const years = oldDrafts(l).map(String),
    [year, setYear] = useState(years[0]);
  if (!years.length)
    return <Empty>A draft appears here {JUDGE_AFTER} seasons later, in the order of today.</Empty>;
  const shown = years.includes(year) ? year : years[0],
    rows = redraft(l, +shown).map((r, i) => ({ ...r, now: i + 1 }));
  return (
    <div className="fx-fill">
      <div className="fx-actions">
        <Pick label="Draft" value={shown} list={years} onChange={setYear} />
      </div>
      <p className="fx-muted">
        {rows.length} players of this draft have played in the league. They are in the order of
        their best overall.
      </p>
      <Table<Redrafted & { now: number }>
        label="Draft, looked at again"
        rows={rows}
        id={(r) => r.p.id}
        empty="Nobody from this draft has played in the league."
        cols={[
          {
            key: "now",
            label: "Now",
            title: "Place today",
            value: (r) => -r.now,
            show: (r) => r.now,
          },
          {
            key: "then",
            label: "Then",
            title: "Place in the draft",
            value: (r) => -r.p.drafted!.overall,
            show: (r) => r.p.drafted!.overall,
          },
          nameCol(l),
          { key: "pos", label: "Pos", text: true, value: (r) => r.p.position },
          {
            key: "by",
            label: "Drafted by",
            text: true,
            value: (r) => clubOf(l, r.p.drafted!.clubId)?.short ?? "",
            show: (r) => <ClubCell l={l} id={r.p.drafted!.clubId} />,
          },
          { key: "best", label: "Best OVR", value: (r) => r.best },
          {
            key: "ovr",
            label: "OVR",
            value: (r) => (r.p.status === "retired" ? null : overall(r.p)),
            show: (r) => (r.p.status === "retired" ? "Retired" : overall(r.p)),
          },
          { key: "gp", label: "GP", value: (r) => r.gp },
          {
            key: "pts",
            label: "PTS",
            value: (r) => (r.p.position === "G" ? null : r.points),
            show: (r) => (r.p.position === "G" ? "—" : r.points),
          },
          {
            key: "w",
            label: "W",
            title: "Wins of a goalie",
            value: (r) => (r.p.position === "G" ? r.w : null),
            show: (r) => (r.p.position === "G" ? r.w : "—"),
          },
        ]}
      />
    </div>
  );
}

function Rivals({ l }: { l: League }) {
  const [who, setWho] = useState<"Your club" | "All clubs">("Your club");
  const rows = rivalries(l).filter((r) => who === "All clubs" || r.clubs.includes(l.user));
  return (
    <div className="fx-fill">
      <div className="fx-actions">
        <Pick label="Show" value={who} list={["Your club", "All clubs"]} onChange={setWho} />
      </div>
      <p className="fx-muted">Clubs that met in the playoffs more than once in this career.</p>
      <Table<Rivalry>
        label="Playoff rivalries"
        rows={rows}
        id={(r) => r.clubs.join()}
        empty="No such meetings yet."
        cols={[
          {
            key: "a",
            label: "Club",
            text: true,
            value: (r) => clubName(clubOf(l, r.clubs[0])),
            show: (r) => <ClubCell l={l} id={r.clubs[0]} />,
          },
          {
            key: "b",
            label: "Against",
            text: true,
            value: (r) => clubName(clubOf(l, r.clubs[1])),
            show: (r) => <ClubCell l={l} id={r.clubs[1]} />,
          },
          { key: "met", label: "Met", value: (r) => r.met },
          {
            key: "won",
            label: "Series won",
            value: (r) => r.won[0] - r.won[1],
            show: (r) => r.won.join("–"),
          },
          { key: "last", label: "Last", value: (r) => r.last, show: (r) => seasonLabel(r.last) },
        ]}
      />
    </div>
  );
}
