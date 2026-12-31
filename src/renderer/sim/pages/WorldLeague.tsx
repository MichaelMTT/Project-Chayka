import { College } from "./College";
import { useEffect, useState } from "react";
import { seasonLabel, shortDate } from "../franchise/core.mts";
import {
  placeName,
  seasonsOf,
  seasonView,
  type Entry,
  type Listed,
  type SeasonView,
} from "../franchise/hockeyWorld.mts";
import { threes } from "../franchise/records.mts";
import type { League } from "../franchise/types.mts";
import { FilterBar, NoneLeft, useFilter } from "../ui/Filters";
import { Grid, Panel } from "../ui/Layout";
import { Empty, Pick, Tabs } from "../ui/parts";
import {
  keep,
  openPage,
  rememberLeague,
  useFranchise,
  useTab,
  worldSeasonKey,
  worldViewKey,
} from "../ui/store";
import {
  byDate,
  Crumbs,
  Games,
  LeagueMark,
  PeopleTable,
  PersonButton,
  PlaceMark,
  pointsOf,
  saveRate,
  StandingsTable,
  TeamButton,
} from "../ui/world";
import { LocalNotice } from "./LocalWorld";

const views = ["Overview", "Games", "Players"] as const;
/** The season on screen. An old choice that this league does not have means the current one. */
export function useWorldSeason(l: League, e: Entry) {
  const saved = Number(useFranchise((s) => s.tab[worldSeasonKey]));
  const list = seasonsOf(l, e);
  const season = list.includes(saved) ? saved : l.season;
  return { season, list, view: seasonView(l, e, season) };
}
export const SeasonPick = ({ season, list }: { season: number; list: number[] }) =>
  list.length > 1 ? (
    <Pick
      label="Season"
      hide
      value={String(season)}
      list={list.map(String)}
      names={Object.fromEntries(list.map((s) => [s, seasonLabel(s)]))}
      onChange={(v) => keep(worldSeasonKey, v)}
    />
  ) : (
    <>{seasonLabel(season)}</>
  );

export function WorldLeaguePage({ l, e }: { l: League; e: Entry }) {
  const { season, list, view } = useWorldSeason(l, e);
  const [showCollege, openCollege] = useState(false);
  const college = e.name === "NCAA" && showCollege;
  const [tab, setTab] = useTab(worldViewKey, views);
  useEffect(() => rememberLeague(e.id), [e.id]);
  const done = view.total ? Math.round((100 * view.played) / view.total) : 0;
  return (
    <div className="fx-fill fx-world">
      <Crumbs e={e} here={e.name} />
      <header className="fx-worldhead">
        <LeagueMark l={l} e={e} size={58} />
        <div>
          <h2>{e.name}</h2>
          <p>
            <PlaceMark code={e.country} /> {placeName(e.country)} · {e.level ?? "Level not listed"}
          </p>
        </div>
        {!college && (
          <dl>
            <div>
              <dt>Season</dt>
              <dd>
                <SeasonPick season={season} list={list} />
              </dd>
            </div>
            <div>
              <dt>Teams</dt>
              <dd>{e.teams.length || "Unknown"}</dd>
            </div>
            <div>
              <dt>Players</dt>
              <dd>
                {view.ageHolds
                  ? view.people?.length + " active · " + view.ageHolds + " held for age review"
                  : e.coverage}
              </dd>
            </div>
            {view.total > 0 && (
              <div>
                <dt>Games played</dt>
                <dd>
                  <progress max={100} value={done} aria-label="Season progress" /> {view.played} of{" "}
                  {view.total}
                </dd>
              </div>
            )}
          </dl>
        )}
        {e.name === "NCAA" && (
          <button onClick={() => openCollege(!college)}>
            {college ? "League view" : "D1 rosters"}
          </button>
        )}
        {!college && e.kind !== "missing" && (
          <Tabs label={worldViewKey} list={views} value={tab} onChange={setTab} />
        )}
      </header>
      {college ? (
        <College l={l} />
      ) : e.kind === "missing" ? (
        <Empty>
          This career has no complete club list for {e.name}, so there is nothing to show. A local
          roster folder that lists every club adds it.
        </Empty>
      ) : tab === "Games" ? (
        <Schedule l={l} e={e} view={view} />
      ) : tab === "Players" ? (
        <Players l={l} e={e} view={view} />
      ) : (
        <Overview l={l} e={e} view={view} />
      )}
    </div>
  );
}
/** Rates need a quarter of the busiest goalie's games, so one good night does not lead. */
const leadersOf = (people: Listed[]) => {
  const skaters = people.filter((r) => r.position !== "G" && pointsOf(r));
  const goalies = people.filter((r) => r.position === "G" && r.line?.gp);
  const most = Math.max(0, ...goalies.map((r) => r.line!.gp));
  const top = (list: Listed[], value: (r: Listed) => number) =>
    [...list].sort((a, b) => value(b) - value(a) || a.name.localeCompare(b.name)).slice(0, 3);
  return [
    ["Points", top(skaters, pointsOf), pointsOf],
    ["Goals", top(skaters, (r) => r.line!.g), (r: Listed) => r.line!.g],
    [
      "Save percentage",
      top(
        goalies.filter((r) => r.line!.gp >= most / 4 && saveRate(r) != null),
        (r) => saveRate(r)!,
      ),
      (r: Listed) => threes(saveRate(r)),
    ],
  ] as const;
};
function Overview({ l, e, view }: { l: League; e: Entry; view: SeasonView }) {
  const past = view.fixtures.filter((g) => g.score).sort(byDate),
    next = view.fixtures.filter((g) => !g.score && g.date > l.date).sort(byDate);
  const played = view.table.filter((r) => r.gp);
  const per = (r: (typeof played)[number], k: "gf" | "ga") => r[k] / r.gp;
  const leaders = leadersOf(view.people ?? []).filter(([, rows]) => rows.length);
  // Without players there is room for more teams.
  const most = leaders.length ? 1 : 5;
  const teams = [
    ["Goals a game", "gf", [...played].sort((a, b) => per(b, "gf") - per(a, "gf")).slice(0, most)],
    [
      "Allowed a game",
      "ga",
      [...played].sort((a, b) => per(a, "ga") - per(b, "ga")).slice(0, most),
    ],
  ] as const;
  return (
    <Grid className="fx-worldhome" cols="minmax(0,1.55fr) minmax(0,1fr) minmax(0,1fr)">
      <div className="fx-fill">
        <StandingsTable l={l} e={e} view={view} />
        <p className="fx-muted fx-worldrules">{view.rules}.</p>
      </div>
      <Grid rows={next.length ? "minmax(0,1.2fr) minmax(0,1fr)" : undefined}>
        <Panel title="Latest results">
          {past.length ? (
            <Games l={l} e={e} label="Latest results" list={past.slice(-12).reverse()} />
          ) : (
            <Empty>
              {view.scoreless && view.played
                ? "Scores of single games are not kept for this league. The standings include every game."
                : e.kind === "cup" && !l.cup
                  ? "The first tournament of this career starts on December 26."
                  : "No games yet."}
            </Empty>
          )}
          {e.kind === "cup" && (
            <button onClick={() => openPage("League", "Other leagues/World juniors")}>
              Watch games and see past winners
            </button>
          )}
        </Panel>
        {next.length > 0 && (
          <Panel title="Next games" className="fx-worldnext">
            <Games l={l} e={e} label="Next games" list={next.slice(0, 12)} />
          </Panel>
        )}
      </Grid>
      <Panel title="Leaders" className="fx-worldleaders">
        {leaders.map(([name, rows, value]) => (
          <section key={name}>
            <h3>{name}</h3>
            <ol className="fx-list">
              {rows.map((r) => (
                <li key={r.id}>
                  <PersonButton l={l} e={e} r={r} />
                  <b>{value(r)}</b>
                </li>
              ))}
            </ol>
          </section>
        ))}
        {!leaders.length && (
          <Empty>
            {!view.people
              ? "Players of earlier seasons are not kept."
              : view.people.length
                ? "No player statistics yet."
                : "No named players are listed for this league."}
          </Empty>
        )}
        {played.length > 0 &&
          teams.map(([name, key, rows]) => (
            <section key={key}>
              <h3>{name}</h3>
              <ol className="fx-list">
                {rows.map((r) => (
                  <li key={r.id}>
                    <TeamButton l={l} e={e} id={r.id} />
                    <b>{per(r, key).toFixed(2)}</b>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        <LocalNotice l={l} e={e} view={view} />
        {e.kind === "generated" && (
          <p className="fx-muted fx-worldnote">
            Only draft prospects, unsigned picks and young free agents have names. Games are worked
            out from strengths, not on the game engine.
          </p>
        )}
      </Panel>
    </Grid>
  );
}
function Schedule({ l, e, view }: { l: League; e: Entry; view: SeasonView }) {
  const [team, setTeam] = useState("");
  const days = new Map<string, SeasonView["fixtures"]>();
  for (const g of [...view.fixtures].sort(byDate))
    if (!team || [g.home, g.away].includes(team))
      days.set(g.date, [...(days.get(g.date) ?? []), g]);
  const dates = [...days.keys()];
  const near = dates.findIndex((d) => d >= l.date);
  const [from, setFrom] = useState<number | null>(null);
  const size = 8,
    last = Math.max(0, dates.length - size);
  const at = Math.min(last, from ?? (near < 0 ? last : Math.max(0, near - 4)));
  return (
    <div className="fx-fill">
      <div className="fx-actions">
        <Pick
          label="Team"
          value={team}
          list={["", ...e.teams.map((t) => t.id)]}
          names={{ "": "All teams", ...Object.fromEntries(e.teams.map((t) => [t.id, t.name])) }}
          onChange={(v) => {
            setTeam(v);
            setFrom(null);
          }}
        />
        <button disabled={!at} onClick={() => setFrom(Math.max(0, at - size))}>
          Earlier
        </button>
        <button disabled={at >= last} onClick={() => setFrom(at + size)}>
          Later
        </button>
        {view.scoreless && (
          <span className="fx-muted">
            Scores of single games are not kept for this league. The standings include them.
          </span>
        )}
      </div>
      {dates.length ? (
        <div className="fx-worlddays" role="region" aria-label="Games by day" tabIndex={0}>
          {dates.slice(at, at + size).map((d) => (
            <section key={d}>
              <h3>{shortDate(d)}</h3>
              <Games
                l={l}
                e={e}
                day={false}
                label={"Games on " + shortDate(d)}
                list={days.get(d)!}
              />
            </section>
          ))}
        </div>
      ) : (
        <Empty>No schedule is known for this season.</Empty>
      )}
    </div>
  );
}
function Players({ l, e, view }: { l: League; e: Entry; view: SeasonView }) {
  const [kind, setKind] = useState<"Skaters" | "Goalies">("Skaters");
  const goalies = kind === "Goalies";
  const f = useFilter(
    "World players " + e.id,
    (view.people ?? []).filter((r) => (r.position === "G") === goalies),
    {
      search: (r) => r.name + " " + e.teams.find((t) => t.id === r.team)?.name,
      facets: [
        {
          key: "team",
          label: "Team",
          any: "All teams",
          choices: e.teams.map((t) => ({ id: t.id, name: t.name, fits: (r) => r.team === t.id })),
        },
      ],
    },
  );
  if (!view.people)
    return <Empty>Players of earlier seasons are not kept. Choose the current season.</Empty>;
  if (!view.people.length)
    return (
      <Empty>
        No named players are listed for this league.{" "}
        {e.trimmed
          ? "Choose Full in Manage leagues to scout players."
          : view.ageHolds
            ? "Player listings are held for age review."
            : "No roster data is available for scouting."}
      </Empty>
    );
  return (
    <div className="fx-fill">
      <FilterBar of={f} hint="Find a player or team">
        <Tabs
          label="Player type"
          list={["Skaters", "Goalies"] as const}
          value={kind}
          onChange={setKind}
        />
      </FilterBar>
      <PeopleTable
        l={l}
        e={e}
        rows={f.rows}
        goalies={goalies}
        label={kind + " of " + e.name}
        size={30}
        filter={f.mark}
        empty={<NoneLeft of={f} empty="Nobody here is listed." />}
      />
    </div>
  );
}
