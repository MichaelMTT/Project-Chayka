import { College } from "./College";
import { Star } from "lucide-react";
import { coverageLabel, favoriteLeagues, toggleFavorite } from "../ui/worldCoverage.mts";
import "./WorldDirectory.css";
import { useMemo, useState } from "react";
import { matches, type Kit } from "../franchise/filters.mts";
import {
  findLeague,
  findTeam,
  groups,
  leaderOf,
  placeName,
  seasonView,
  type Entry,
} from "../franchise/hockeyWorld.mts";
import type { League } from "../franchise/types.mts";
import { FilterBar, NoneLeft, useFilter } from "../ui/Filters";
import { Grid, Panel } from "../ui/Layout";
import { Tabs } from "../ui/parts";
import { tabsOf } from "../ui/pages.mts";
import { personKey, teamKey, useFranchise, useTab, worldKey } from "../ui/store";
import { LeagueMark, PlaceMark, TeamMark, useCatalogue, visitLeague, visitTeam } from "../ui/world";
import { Cup } from "./Cup";
import { DraftedProspects } from "./DraftedProspects";
import { DirectoryNotice } from "./LocalWorld";
import { World } from "./World";
import { WorldClub } from "./WorldClub";
import { WorldLeaguePage } from "./WorldLeague";
import { WorldPerson } from "./WorldPerson";

/** Everything played outside the user's own league: one directory, and a page for whatever it opens */
export function HockeyWorld({ l }: { l: League }) {
  const list = useCatalogue(l);
  const names = tabsOf["Other leagues"].filter((t) => t !== "Statistics" || !l.realCompetitions);
  const [tab, setTab] = useTab("Other leagues", names);
  const league = useFranchise((s) => s.tab[worldKey]),
    team = useFranchise((s) => s.tab[teamKey]),
    person = useFranchise((s) => s.tab[personKey]);
  if (tab === "Prospect leagues") {
    if (league === "local-d1" || league === "local-d3")
      return (
        <College
          key={[league, team, person].join(":")}
          l={l}
          d3={league === "local-d3"}
          school={team}
          initial={person?.split("/")[0]}
        />
      );
    const at = findTeam(list, team, league);
    const listed =
      at && person && seasonView(l, at.entry).people?.find((r) => r.id === person && !r.p);
    if (listed) return <WorldPerson key={listed.id} l={l} e={at.entry} team={at.team} r={listed} />;
    if (at && !at.team.clubId)
      return <WorldClub key={at.entry.id + at.team.id} l={l} team={at.team.id} league={at.entry} />;
    const entry = findLeague(list, league);
    if (entry && entry.kind !== "main" && entry.kind !== "affiliate")
      return <WorldLeaguePage key={entry.id} l={l} e={entry} />;
  }
  return (
    <div className="fx-fill fx-world">
      <Tabs
        label="Other leagues"
        list={names}
        value={tab}
        onChange={setTab}
        names={l.realCompetitions ? { "World juniors": "World juniors (simulation)" } : undefined}
      />
      {tab === "Prospect leagues" && <Directory l={l} list={list} />}
      {tab === "Drafted prospects" && <DraftedProspects l={l} />}
      {tab === "Statistics" && <World l={l} />}
      {tab === "World juniors" && <Cup l={l} />}
    </div>
  );
}
const MOST = 80;
function Directory({ l, list }: { l: League; list: Entry[] }) {
  const [favorites, setFavorites] = useState(favoriteLeagues);
  const recent = useFranchise((s) => s.recentLeagues);
  const country = {
    key: "country",
    label: "Country",
    any: "All countries",
    choices: [...new Set(list.map((e) => e.country))]
      .map((id) => ({ id, name: placeName(id), fits: (e: Entry) => e.country === id }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
  const kit: Kit<Entry> = {
    search: (e) => [e.name, placeName(e.country), ...e.teams.map((t) => t.name)].join("\n"),
    facets: [
      country,
      {
        key: "group",
        label: "Type",
        any: "All types",
        choices: groups
          .filter((g) => list.some((e) => e.group === g))
          .map((g) => ({ id: g, name: g, fits: (e) => e.group === g })),
      },
    ],
    quick: [
      {
        key: "favorites",
        name: "Favorites",
        title: "Show favorite leagues",
        fits: (e) => favorites.includes(e.id),
      },
      {
        key: "rosters",
        name: "With players",
        title: "Leagues with named players",
        fits: (e) => e.kind !== "missing" && (!e.field || e.teams.some((t) => !!t.players)),
      },
    ],
  };
  const f = useFilter("Hockey World", list, kit);
  const leaders = useMemo(() => new Map(list.map((e) => [e.id, leaderOf(l, e)])), [l, list]);
  const q = f.picked.search ?? "";
  const teams = f.rows
    .flatMap((e) => {
      const all = e.teams.map((team) => ({ e, team }));
      const named = q ? all.filter(({ team }) => matches(team.name, q)) : all;
      return named.length ? named : all;
    })
    .sort((a, b) => a.team.name.localeCompare(b.team.name));
  const visited = recent.flatMap((id) => findLeague(list, id) ?? []);
  const chosen = f.picked.country ?? "";
  return (
    <>
      <DirectoryNotice l={l} list={list} />
      <FilterBar
        // Countries have a list of their own beside the leagues.
        of={{ ...f, kit: { ...kit, facets: kit.facets!.slice(1) } }}
        what={["league", "leagues"]}
        hint="Find league or team"
      />
      {visited.length > 0 && (
        <div className="fx-worldrecent" role="group" aria-label="Recently visited leagues">
          <span className="fx-muted">Recent</span>
          {visited.map((e) => (
            <button key={e.id} onClick={() => visitLeague(e)}>
              <LeagueMark l={l} e={e} size={20} />
              {e.name}
            </button>
          ))}
        </div>
      )}
      <Grid className="fx-directory" cols="minmax(9.5rem,12rem) minmax(0,2.1fr) minmax(0,1fr)">
        <Panel title="Countries">
          <ul className="fx-places">
            {[{ id: "", name: "All countries" }, ...country.choices].map((c) => {
              const count = c.id ? f.left("country", c.id) : null;
              return (
                <li key={c.id}>
                  <button
                    aria-pressed={chosen === c.id}
                    disabled={count === 0 && chosen !== c.id}
                    onClick={() => f.set("country", c.id)}
                  >
                    <PlaceMark code={c.id} />
                    <span>{c.name}</span>
                    {count != null && <small>{count}</small>}
                  </button>
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel title="Leagues" label="Leagues">
          {f.rows.length ? (
            <table className="fx-table fx-leagues" aria-label="Leagues">
              <thead>
                <tr>
                  {["League", "Country", "Level", "Teams", "In first place"].map((h) => (
                    <th key={h} scope="col" data-text={h !== "Teams" || undefined}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              {groups.map((g) => {
                const own = f.rows.filter((e) => e.group === g);
                if (!own.length) return null;
                return (
                  <tbody key={g}>
                    <tr className="fx-leaguegroup">
                      <th colSpan={5} scope="rowgroup" data-text>
                        {g}
                      </th>
                    </tr>
                    {own.map((e) => {
                      const top = leaders.get(e.id);
                      const favorite = favorites.includes(e.id);
                      return (
                        <tr
                          key={e.id}
                          data-league={e.id}
                          data-opens
                          onClick={(x) => {
                            if (!(x.target as Element).closest("button")) visitLeague(e);
                          }}
                        >
                          <td data-text>
                            <div className="world-choice">
                              <button className="fx-name" onClick={() => visitLeague(e)}>
                                <LeagueMark l={l} e={e} />
                                <span>{e.name}</span>
                              </button>
                              <button
                                className="world-favorite"
                                aria-label={`Favorite ${e.name}`}
                                aria-pressed={favorite}
                                onClick={() => setFavorites(toggleFavorite(e.id))}
                              >
                                <Star size={15} fill={favorite ? "currentColor" : "none"} />
                              </button>
                            </div>
                          </td>
                          <td data-text>{placeName(e.country)}</td>
                          <td data-text className={e.level ? undefined : "fx-muted"}>
                            {e.level ?? "Not listed"}
                            <small className="fx-muted world-depth">{coverageLabel(e)}</small>
                          </td>
                          <td>{e.teams.length || "—"}</td>
                          <td data-text>
                            {top ? (
                              <button className="fx-name" onClick={() => visitTeam(e, top)}>
                                <TeamMark l={l} e={e} team={top} size={20} />
                                <span>{top.name}</span>
                              </button>
                            ) : (
                              <span className="fx-muted">
                                {coverageLabel(e) === "Directory only"
                                  ? "No standings"
                                  : "No games yet"}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                );
              })}
            </table>
          ) : (
            <NoneLeft of={f} />
          )}
        </Panel>
        <Panel title="Teams" more={<small className="fx-muted">{teams.length}</small>}>
          <ul className="fx-worldteams" aria-label="Teams">
            {teams.slice(0, MOST).map(({ e, team }) => (
              <li key={e.id + "/" + team.id}>
                <button className="fx-name" onClick={() => visitTeam(e, team)}>
                  <TeamMark l={l} e={e} team={team} />
                  <span>{team.name}</span>
                </button>
                <small className="fx-muted">{e.name}</small>
              </li>
            ))}
          </ul>
          {teams.length > MOST && (
            <p className="fx-muted">
              {teams.length - MOST} more. Search, or choose a country or type.
            </p>
          )}
        </Panel>
      </Grid>
    </>
  );
}
