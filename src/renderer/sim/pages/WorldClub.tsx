import { upcoming } from "../ui/worldCoverage.mts";
import { ageOf, clubOf, longDate, seasonLabel } from "../franchise/core.mts";
import {
  catalogue,
  findTeam,
  formOf,
  placeName,
  share,
  type Entry,
  type Listed,
} from "../franchise/hockeyWorld.mts";
import { threes } from "../franchise/records.mts";
import type { League } from "../franchise/types.mts";
import { inWorld } from "../franchise/world.mts";
import { ClubCell, nameCol, TeamLink } from "../ui/bits";
import { Grid, Panel } from "../ui/Layout";
import { Empty } from "../ui/parts";
import { openWorld } from "../ui/store";
import { Table, type Col } from "../ui/Table";
import { byDate, Crumbs, Games, PeopleTable, TeamMark } from "../ui/world";
import { LocalNotice } from "./LocalWorld";
import { claim } from "./World";
import { SeasonPick, useWorldSeason } from "./WorldLeague";

const nth = (n: number) =>
  n + (n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th"));
/** The folder writes some towns without their accents. */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** One team of any league outside the career's own: its place, its games and everyone known there */
export function WorldClub({
  l,
  team: key,
  league,
}: {
  l: League;
  team: string;
  /** Club ids can recur, so the league that is open comes along */
  league?: Entry;
}) {
  const found = findTeam(league ? [league] : catalogue(l), key);
  return found ? <Club l={l} e={found.entry} team={found.team} /> : <Empty>Unknown team.</Empty>;
}
function Club({ l, e, team }: { l: League; e: Entry; team: Entry["teams"][number] }) {
  const { season, list, view } = useWorldSeason(l, e);
  const index = view.groups?.findIndex((t) => t.some((r) => r.id === team.id)) ?? -1;
  const table = view.groups?.[index] ?? view.table;
  const at = table.findIndex((r) => r.id === team.id),
    row = table[at];
  const people = view.people?.filter((r) => r.team === team.id) ?? [];
  const skaters = people.filter((r) => r.position !== "G"),
    goalies = people.filter((r) => r.position === "G");
  const own = view.fixtures.filter((g) => [g.home, g.away].includes(team.id)).sort(byDate);
  const past = own.filter((g) => g.score),
    next = own.filter((g) => upcoming(l, e, g)).slice(0, 6);
  const form = formOf(past, team.id).slice(-5);
  const left = e.generated
    ? Object.values(l.players)
        .filter(
          (p) =>
            !inWorld(l, p) &&
            p.status !== "retired" &&
            (p.world?.some((s) => s.team === team.id) || l.world?.stats[p.id]?.team === team.id),
        )
        .map((p) => ({ p }))
    : [];
  // Nobody outside the career has rights the game could know about.
  const rights: Col<Listed>[] = people.some((r) => r.p)
    ? [
        {
          key: "claim",
          label: "NHL rights",
          text: true,
          value: (r) => (r.p ? claim(l, r.p) : ""),
          show: (r) =>
            r.p?.clubId ? <TeamLink l={l} id={r.p.clubId} /> : r.p ? claim(l, r.p) : "—",
        },
      ]
    : [];
  const facts: [string, React.ReactNode][] = [
    ["Season", <SeasonPick key="season" season={season} list={list} />],
    [
      "Record",
      row?.gp
        ? `${row.w}-${row.l}-${row.otl}`
        : index >= 0
          ? "No group games yet"
          : "No games yet this season",
    ],
    ...((row?.gp
      ? [
          ["Points", `${row.pts} (${threes(share(row))})`],
          ["Goals", `${row.gf} for, ${row.ga} against`],
        ]
      : []) as [string, React.ReactNode][]),
    ...((form.length
      ? [
          [
            "Last five",
            <span key="form" className="fx-worldform">
              {form.map((x, i) => (
                <b key={i} data-result={x}>
                  {x}
                </b>
              ))}
            </span>,
          ],
        ]
      : []) as [string, React.ReactNode][]),
    ...((e.field ? [["NHL affiliation", "Not listed"]] : []) as [string, React.ReactNode][]),
  ];
  const nobody = !view.people
    ? `The roster of ${seasonLabel(season)} was not kept.`
    : e.field && !team.players
      ? "No roster is listed for this team. Its results use unnamed players."
      : e.kind === "cup"
        ? "The team is chosen when the tournament starts."
        : "Nobody the career knows plays here now.";
  return (
    <div className="fx-fill fx-world">
      <Crumbs e={e} team={team} here={team.name} />
      <header className="fx-worldhead">
        <TeamMark l={l} e={e} team={team} size={72} />
        <div>
          <h2>{team.name}</h2>
          <p>
            {team.city && !plain(team.name).includes(plain(team.city)) && team.city + " · "}
            {row?.gp
              ? `${nth(at + 1)} of ${table.length} in ${index < 0 ? "" : ["Group A · ", "Group B · ", "Group C · ", "Bottom four · "][index]}`
              : ""}
            <button className="fx-name" onClick={() => openWorld(e.id)}>
              {e.name}
            </button>
            {" · "}
            {placeName(e.country)}
          </p>
        </div>
        <dl>
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </header>
      <Grid cols="minmax(0,1.7fr) minmax(0,1fr)">
        {people.length ? (
          <Grid
            rows={goalies.length && skaters.length ? "minmax(0,2.6fr) minmax(0,1fr)" : undefined}
          >
            {skaters.length > 0 && (
              <PeopleTable
                l={l}
                e={e}
                rows={skaters}
                goalies={false}
                team={false}
                label="Skaters"
                extra={rights}
                empty=""
              />
            )}
            {goalies.length > 0 && (
              <PeopleTable
                l={l}
                e={e}
                rows={goalies}
                goalies
                team={false}
                label="Goalies"
                extra={rights}
                empty=""
              />
            )}
          </Grid>
        ) : (
          <Panel title="Roster">
            <Empty>{nobody}</Empty>
          </Panel>
        )}
        <Grid rows={e.generated ? "minmax(0,1fr) minmax(0,1.4fr)" : undefined}>
          <Panel title={past.length ? "Games" : "Next games"}>
            {next.length > 0 && past.length > 0 && <h3>Next</h3>}
            {next.length > 0 && <Games l={l} e={e} team={team.id} label="Next games" list={next} />}
            {past.length > 0 && (
              <>
                <h3>Results</h3>
                <Games
                  l={l}
                  e={e}
                  team={team.id}
                  label="Results"
                  list={past.slice(-10).reverse()}
                />
              </>
            )}
            {!next.length && !past.length && (
              <Empty>
                {e.kind === "cup" ? "No games are planned yet." : "The season is over."}
              </Empty>
            )}
            {view.scoreless && !!row?.gp && (
              <p className="fx-muted">
                Scores of single games are not kept for this league. The record includes them.
              </p>
            )}
            {e.generated && !row?.gp && next[0] && (
              <p className="fx-muted">The season starts on {longDate(next[0].date)}.</p>
            )}
            <LocalNotice l={l} e={e} view={view} />
            {e.generated && (
              <p className="fx-muted">
                Only draft prospects, unsigned picks and young free agents are listed. The other
                players have no names.
              </p>
            )}
          </Panel>
          {e.generated && (
            <Panel title="Played here before">
              <Table
                label="Played here before"
                rows={left}
                id={(r) => r.p.id}
                size={10}
                empty="Nobody has moved on yet."
                cols={[
                  nameCol(l),
                  { key: "pos", label: "Pos", text: true, value: (r) => r.p.position },
                  { key: "age", label: "Age", value: (r) => ageOf(l, r.p) },
                  {
                    key: "club",
                    label: "Club",
                    text: true,
                    value: (r) => (r.p.clubId ? clubOf(l, r.p.clubId).short : ""),
                    show: (r) => <ClubCell l={l} id={r.p.clubId} />,
                  },
                ]}
              />
            </Panel>
          )}
        </Grid>
      </Grid>
    </div>
  );
}
