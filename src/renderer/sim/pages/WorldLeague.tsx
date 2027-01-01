import { useEffect, useState } from "react";
import { seasonLabel, shortDate } from "../franchise/core.mts";
import {
  placeName,
  seasonsOf,
  seasonView,
  type Entry,
  type Listed,
  type SeasonView,
  type WorldTeam,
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
import { Table } from "../ui/Table";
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
  visitTeam,
} from "../ui/world";
import { coverageLabel, upcoming } from "../ui/worldCoverage.mts";
import { LocalNotice } from "./LocalWorld";
import "./WorldLeagueTabs.css";

const worldLeagueViews = ["Overview", "Standings", "Games", "Leaders", "Teams", "Players"] as const;
type ViewProps = { l: League; e: Entry; view: SeasonView };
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
  const [tab, setTab] = useTab(worldViewKey, worldLeagueViews);
  useEffect(() => rememberLeague(e.id), [e.id]);
  const done = view.total ? Math.round((100 * view.played) / view.total) : 0;
  const winner = e.kind === "cup" ? l.cups?.find((c) => c.season <= view.season) : undefined;
  return (
    <div className="fx-fill fx-world">
      <Crumbs e={e} here={e.name} />
      <header className="fx-worldhead">
        <LeagueMark l={l} e={e} size={58} />
        <div>
          <h2>{e.name}</h2>
          <p>
            <PlaceMark code={e.country} /> {placeName(e.country)} · {e.level ?? "Level not listed"}{" "}
            · {coverageLabel(e)}
          </p>
        </div>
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
          {winner && e.teams.some((team) => team.id === winner.gold) && (
            <div>
              <dt>{winner.season === view.season ? "Champion" : "Latest recorded champion"}</dt>
              <dd>
                <TeamButton l={l} e={e} id={winner.gold} size={20} />
                {winner.season !== view.season && seasonLabel(winner.season)}
              </dd>
            </div>
          )}
        </dl>
      </header>
      {e.kind !== "missing" && (
        <Tabs label={worldViewKey} list={worldLeagueViews} value={tab} onChange={setTab} />
      )}
      {e.kind === "missing" ? (
        <Empty>
          This career has no complete club list for {e.name}, so there is nothing to show. A local
          roster folder that lists every club adds it.
        </Empty>
      ) : tab === "Games" ? (
        <Schedule l={l} e={e} view={view} />
      ) : tab === "Players" ? (
        <Players l={l} e={e} view={view} />
      ) : tab === "Standings" ? (
        <Standings l={l} e={e} view={view} />
      ) : tab === "Leaders" ? (
        <Leaders l={l} e={e} view={view} />
      ) : tab === "Teams" ? (
        <Teams l={l} e={e} />
      ) : (
        <Overview l={l} e={e} view={view} />
      )}
    </div>
  );
}
/** Rates need a quarter of the busiest goalie's games, so one good night does not lead. */
const leadersOf = (people: Listed[], limit: number) => {
  const skaters = people.filter((r) => r.position !== "G" && pointsOf(r));
  const goalies = people.filter((r) => r.position === "G" && r.line?.gp);
  const most = Math.max(0, ...goalies.map((r) => r.line!.gp));
  const top = (list: Listed[], value: (r: Listed) => number) =>
    [...list].sort((a, b) => value(b) - value(a) || a.name.localeCompare(b.name)).slice(0, limit);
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
function Standings({ l, e, view }: ViewProps) {
  const [group, setGroup] = useState(-1);
  const table = view.groups?.[group] ?? view.table;
  return (
    <div className="fx-fill">
      {view.table.length ? (
        <>
          {view.groups && (
            <label>
              Standings{" "}
              <select
                aria-label="ELJ standings"
                value={group}
                onChange={(event) => setGroup(Number(event.target.value))}
              >
                <option value={-1}>First phase</option>
                {["Group A", "Group B", "Group C", "Bottom four"].map((name, i) => (
                  <option key={name} value={i}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <StandingsTable l={l} e={e} view={view} rows={table} />
        </>
      ) : (
        <Empty>No standings are available for this season.</Empty>
      )}
      {view.table.length > 0 && view.rules && (
        <p className="fx-muted fx-worldrules">{view.rules}.</p>
      )}
    </div>
  );
}
function Teams({ l, e }: { l: League; e: Entry }) {
  return (
    <Table<WorldTeam>
      label={e.name + " teams"}
      rows={e.teams}
      id={(team) => team.id}
      sort={{ key: "team", dir: 1 }}
      onSelectRow={(team) => visitTeam(e, team)}
      empty="No teams are listed for this competition."
      cols={[
        {
          key: "team",
          label: "Team",
          text: true,
          value: (team) => team.name,
          show: (team) => <TeamButton l={l} e={e} id={team.id} />,
        },
      ]}
    />
  );
}
function Leaders({ l, e, view, compact }: ViewProps & { compact?: boolean }) {
  const played = view.table.filter((r) => r.gp);
  const per = (r: (typeof played)[number], k: "gf" | "ga") => r[k] / r.gp;
  const leaders = leadersOf(view.people ?? [], compact ? 3 : 10).filter(([, rows]) => rows.length);
  // Without players there is room for more teams.
  const most = compact ? (leaders.length ? 1 : 5) : 10;
  const teams = [
    ["Goals a game", "gf", [...played].sort((a, b) => per(b, "gf") - per(a, "gf")).slice(0, most)],
    [
      "Allowed a game",
      "ga",
      [...played].sort((a, b) => per(a, "ga") - per(b, "ga")).slice(0, most),
    ],
  ] as const;
  return (
    <Panel title="Leaders" className="fx-worldleaders" label={e.name + " leaders"}>
      {!leaders.length && (
        <Empty>
          {e.trimmed
            ? "Player statistics are unavailable in Results only mode."
            : !view.people
              ? "Players of earlier seasons are not kept."
              : view.people.length
                ? "No player statistics yet."
                : "No named players are listed for this league."}
        </Empty>
      )}
      <div className={compact ? undefined : "fx-worldleader-grid"}>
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
      </div>
      <LocalNotice l={l} e={e} view={view} />
      {e.kind === "generated" && (
        <p className="fx-muted fx-worldnote">
          Only draft prospects, unsigned picks and young free agents have names. Games are worked
          out from strengths, not on the game engine.
        </p>
      )}
    </Panel>
  );
}
function Overview({ l, e, view }: ViewProps) {
  const past = view.fixtures.filter((g) => g.score).sort(byDate),
    next = view.fixtures.filter((g) => upcoming(l, e, g)).sort(byDate);
  return (
    <Grid className="fx-worldhome" cols="minmax(0,1.55fr) minmax(0,1fr) minmax(0,1fr)">
      <Standings l={l} e={e} view={view} />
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
                  : view.fixtures.length
                    ? "No games have been played yet."
                    : "No results are available for this season."}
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
      <Leaders l={l} e={e} view={view} compact />
    </Grid>
  );
}
function Schedule({ l, e, view }: ViewProps) {
  const scope = "Competition schedule " + e.id + " " + view.season;
  const teamKey = scope + " team";
  const stageKey = scope + " stage";
  const dateKey = scope + " date";
  const savedTeam = useFranchise((s) => s.tab[teamKey]);
  const savedStage = useFranchise((s) => s.tab[stageKey]);
  const savedDate = useFranchise((s) => s.tab[dateKey]);
  const team = savedTeam && e.teams.some((t) => t.id === savedTeam) ? savedTeam : "";
  const fixtures = [...view.fixtures].sort(byDate);
  const stages = [...new Set(fixtures.flatMap((g) => (g.stage ? [g.stage] : [])))];
  const stage = savedStage && stages.includes(savedStage) ? savedStage : "";
  const days = new Map<string, SeasonView["fixtures"]>();
  for (const g of fixtures) {
    if (team && team !== g.home && team !== g.away) continue;
    if (stage && stage !== g.stage) continue;
    const games = days.get(g.date);
    if (games) games.push(g);
    else days.set(g.date, [g]);
  }
  const dates = [...days.keys()];
  const near = dates.findIndex((d) => d >= l.date);
  const from = savedDate ? dates.indexOf(savedDate) : -1;
  const size = 8;
  const last = Math.max(0, dates.length - size);
  const at = from >= 0 ? from : near < 0 ? last : Math.min(last, Math.max(0, near - 4));
  const select = (key: string, value: string) => {
    keep(key, value);
    keep(dateKey, "");
  };
  if (!view.fixtures.length)
    return (
      <Empty>
        {view.scoreless && view.played
          ? "Only the standings are available for this season."
          : "No schedule is available for this season."}
      </Empty>
    );
  return (
    <div className="fx-fill">
      <div className="fx-actions">
        <Pick
          label="Team"
          value={team}
          list={["", ...e.teams.map((t) => t.id)]}
          names={{ "": "All teams", ...Object.fromEntries(e.teams.map((t) => [t.id, t.name])) }}
          onChange={(value) => select(teamKey, value)}
        />
        {stages.length > 0 && (
          <Pick
            label="Stage"
            value={stage}
            list={["", ...stages]}
            names={{ "": "All stages" }}
            onChange={(value) => select(stageKey, value)}
          />
        )}
        {dates.length > 0 && (
          <Pick
            label="Jump to date"
            value={dates[at]}
            list={dates}
            names={Object.fromEntries(dates.map((date) => [date, shortDate(date)]))}
            onChange={(value) => keep(dateKey, value)}
          />
        )}
        <button disabled={!at} onClick={() => keep(dateKey, dates[Math.max(0, at - size)])}>
          Earlier
        </button>
        <button
          disabled={at + size >= dates.length}
          onClick={() => keep(dateKey, dates[at + size])}
        >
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
        <Empty>No games found for these filters.</Empty>
      )}
    </div>
  );
}
function Players({ l, e, view }: { l: League; e: Entry; view: SeasonView }) {
  const [kind, setKind] = useTab("World player type " + e.id, ["Skaters", "Goalies"] as const);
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
          ? "Results only for this career."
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
