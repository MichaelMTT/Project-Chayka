import { useMemo, useState } from "react";
import { unofficialIndex, eventMark, kindOf } from "../franchise/unofficial.mts";
import { plain } from "../franchise/art.mts";
import { verifiedLeagues, markKey, missingLeagues } from "../franchise/realLeagues.mts";
import { faceOf } from "../franchise/art.mts";
import {
  registry,
  eligibleBackground,
  type BackgroundSource,
  type BackgroundPerson,
  type BackgroundLeague,
} from "../franchise/backgroundIndex.mts";
import { backgroundSeason } from "../franchise/backgroundRounds.mts";
import { ageOn, seasonLabel } from "../franchise/core.mts";
import { threes } from "../franchise/records.mts";
import type { League, WorldLine } from "../franchise/types.mts";
import { useArt } from "../ui/art";
import { FilterBar, NoneLeft, useFilter } from "../ui/Filters";
import { Grid, Panel } from "../ui/Layout";
import { Empty, Pick, Picture, Tabs } from "../ui/parts";
import { Table, type Col } from "../ui/Table";

const useSports = (l: League) =>
  useArt((s) => (l.sportsEdition && l.sportsEdition === s.sports?.edition ? s.sports : undefined));
type Row = { person: BackgroundPerson; team: string; age: number; line: WorldLine };
const pct = ({ sa, ga }: WorldLine) => (sa && ga != null ? 1 - ga / sa : null);
const points = (r: Row) => r.line.g + r.line.a;

export function LocalWorld({
  l,
  source,
  back,
}: {
  l: League;
  source: BackgroundSource;
  back?: () => void;
}) {
  const sports = useSports(l);
  const logos = useArt((s) => s.leagues);
  const index = useMemo(() => {
    if (l.realCompetitions && l.unofficialLeagues) {
      const data = unofficialIndex(source);
      return sports ? { ...data, leagues: [...data.leagues, ...sports.fields] } : data;
    }
    const data = registry(source);
    return l.realCompetitions ? { ...data, leagues: verifiedLeagues(data.leagues) } : data;
  }, [source, l.realCompetitions, l.unofficialLeagues, sports]);
  const [name, choose] = useState("");
  const league = index.leagues.find((w) => w.name === name) ?? index.leagues[0];
  const exit = back && <button onClick={back}>Back to prospects</button>;
  if (!league)
    return (
      <div>
        {exit}
        <Empty>
          {l.realCompetitions
            ? "No complete club list is available. Each recognized club needs a local roster."
            : "Each league needs at least two teams with rosters. Check the team and player tables in Settings."}
        </Empty>
      </div>
    );
  return (
    <div className="fx-fill">
      <div className="fx-actions">
        {exit}
        <Picture
          className="fx-crest"
          size={30}
          file={
            logos.get(eventMark(league.name) ?? markKey(league.name)) ??
            logos.get(league.name.toUpperCase())
          }
        >
          {sports?.images[league.name] ? (
            <img data-provider width={30} height={30} alt="" src={sports.images[league.name]} />
          ) : sports && league.name === "NCAA" ? (
            <small data-neutral>NC</small>
          ) : null}
        </Picture>
        <Pick
          label="Local league"
          list={index.leagues.map((w) => w.name)}
          value={league.name}
          onChange={choose}
        />
        <span className="fx-muted">Read-only · Local roster snapshot · Simulated results only</span>
      </div>
      {l.unofficialLeagues && (
        <p className="fx-muted" data-pack>
          {l.sportsEdition && !sports && "Original API-Sports pack unavailable. "}
          {sports && sports.games[league.name] != null && (
            <>
              API-Sports · {sports.games[league.name]} listed games for reference only · Game rules
              simulated ·{" "}
            </>
          )}
          Unofficial · {kindOf(league.name)} · {league.clubs.length} teams ·{" "}
          {league.clubs.reduce((n, c) => n + c.players.length, 0)} local player listings ·{" "}
          {league.clubs.some((c) => c.players.length)
            ? "Local snapshot, completeness unknown"
            : "Directory only"}{" "}
          · Anonymous simulated depth
        </p>
      )}
      {l.realCompetitions && !l.unofficialLeagues && (
        <details className="fx-muted" data-local-coverage>
          <summary>{index.leagues.length} leagues with all recognized clubs · Coverage</summary>
          <p>
            Team lists come from the local folder. Rosters may be incomplete or out of date.
            Schedules and standings use game rules. Career prospects develop separately, without an
            assumed club.
          </p>
          {missingLeagues(index.leagues).length > 0 && (
            <p>Missing clubs or rosters · {missingLeagues(index.leagues).join(", ")}</p>
          )}
        </details>
      )}
      <Competition key={league.id} l={l} league={league} rejected={index.rejected} />
    </div>
  );
}

function Competition({
  l,
  league,
  rejected,
}: {
  l: League;
  league: BackgroundLeague;
  rejected: number;
}) {
  const art = useArt((s) => s.art);
  const [kind, setKind] = useState<"Skaters" | "Goalies">("Skaters"),
    [chosen, select] = useState("");
  const { clubs, excluded, season } = useMemo(() => {
    const copy = eligibleBackground(l, league);
    return { ...copy, season: backgroundSeason(l, copy) };
  }, [l, league]);
  const goalies = kind === "Goalies";
  const rows = clubs.flatMap((c) =>
    c.players
      .filter((p) => (p.position === "G") === goalies)
      .map((person) => ({
        person,
        team: c.name,
        age: ageOn(person.birth, l.date),
        line: season.stats.get(person.id) ?? { season: l.season, team: c.id, gp: 0, g: 0, a: 0 },
      })),
  );
  const f = useFilter<Row>("Local leagues " + league.id + " " + kind, rows, {
    search: (r) => r.person.name + " " + r.team,
    facets: [
      {
        key: "team",
        label: "Club",
        any: "All clubs",
        choices: clubs.map((c) => ({ id: c.id, name: c.name, fits: (r) => r.line.team === c.id })),
      },
    ],
  });
  const leaders = [...f.rows].sort((a, b) =>
    goalies ? (b.line.w ?? 0) - (a.line.w ?? 0) : points(b) - points(a),
  );
  const selected = f.rows.find((r) => r.person.id === chosen) ?? leaders[0];
  const columns: Col<Row>[] = [
    {
      key: "name",
      label: "Player",
      text: true,
      value: (r) => r.person.name,
      show: (r) => (
        <button
          className="fx-name"
          aria-pressed={r === selected}
          onClick={() => select(r.person.id)}
        >
          {r.person.name}
        </button>
      ),
    },
    { key: "team", label: "Club", text: true, value: (r) => r.team },
    { key: "pos", label: "Pos", value: (r) => r.person.position },
    { key: "age", label: "Age", value: (r) => (r.age >= 0 ? r.age : null) },
    { key: "gp", label: "GP", value: (r) => r.line.gp },
    ...(goalies
      ? ([
          { key: "w", label: "W", value: (r) => r.line.w ?? 0 },
          { key: "sa", label: "SA", value: (r) => r.line.sa ?? 0 },
          { key: "ga", label: "GA", value: (r) => r.line.ga ?? 0 },
          { key: "pct", label: "SV%", value: (r) => pct(r.line), show: (r) => threes(pct(r.line)) },
        ] satisfies Col<Row>[])
      : ([
          { key: "g", label: "G", value: (r) => r.line.g },
          { key: "a", label: "A", value: (r) => r.line.a },
          { key: "pts", label: "PTS", value: points, show: (r) => <b>{points(r)}</b> },
        ] satisfies Col<Row>[])),
  ];
  const person = selected?.person;
  const directory = l.unofficialLeagues && clubs.every((c) => !c.players.length);
  const names = new Map(clubs.map((c) => [c.id, c.name]));
  const sports = useSports(l);
  const marks = new Map(clubs.map((c) => [c.id, art?.logos.get(plain(c.localName ?? c.name))]));
  return (
    <div className="fx-fill">
      {!directory && (
        <FilterBar of={f} hint="Find player or club">
          <Tabs
            label="Player type"
            list={["Skaters", "Goalies"] as const}
            value={kind}
            onChange={setKind}
          />
        </FilterBar>
      )}
      <Grid cols={directory ? "minmax(0,1fr)" : "minmax(0,1.8fr) minmax(0,1fr)"}>
        {!directory && (
          <Table<Row>
            wide
            key={kind}
            label="Local league players"
            rows={f.rows}
            cols={columns}
            id={(r) => r.person.id}
            selected={(r) => r === selected}
            filter={f.mark}
            sort={{ key: goalies ? "w" : "pts", dir: -1 }}
            size={25}
            empty={
              <NoneLeft
                of={f}
                empty={
                  l.unofficialLeagues
                    ? "No local players in this view. Standings use anonymous depth."
                    : "No local players available."
                }
              />
            }
          />
        )}
        <Panel title={league.name + " · " + seasonLabel(l.season)} label="Local league details">
          {selected && person && (
            <div className="fx-actions">
              <Picture file={art ? faceOf(art, person) : undefined} size={68} className="fx-face">
                <span className="fx-muted">No photo</span>
              </Picture>
              <div>
                <strong>{person.name}</strong>
                <p>
                  {selected.team} · {person.position}
                  {selected.age >= 0 && " · Age " + selected.age}
                </p>
                <p>
                  {selected.line.gp} GP ·{" "}
                  {goalies
                    ? `${selected.line.w ?? 0} W · ${selected.line.sa ?? 0} SA · ${selected.line.ga ?? 0} GA · ${threes(pct(selected.line))} SV%`
                    : `${selected.line.g} G · ${selected.line.a} A · ${points(selected)} PTS`}
                </p>
              </div>
            </div>
          )}
          <p className="fx-muted">
            {directory
              ? "Simulated standings only. No named players or career rights are assigned."
              : "Development unknown. Players in each role get equal chances in this simulation."}
          </p>
          <h3>Standings · {season.games} games per club</h3>
          <table className="fx-table" aria-label="Local standings">
            <thead>
              <tr>
                {["Club", "GP", "W", "L", "OTL", "PTS"].map((k) => (
                  <th key={k} data-text={k === "Club"}>
                    {k}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {season.table.map((r) => (
                <tr key={r.team}>
                  <td data-text>
                    {l.unofficialLeagues && marks.get(r.team) && (
                      <Picture file={marks.get(r.team)} size={18} className="fx-crest">
                        {null}
                      </Picture>
                    )}{" "}
                    {!marks.get(r.team) &&
                      sports?.images[league.name + "/" + names.get(r.team)] && (
                        <img
                          data-provider
                          width={18}
                          height={18}
                          alt=""
                          src={sports.images[league.name + "/" + names.get(r.team)]}
                        />
                      )}
                    {names.get(r.team)}
                  </td>
                  <td>{r.gp}</td>
                  <td>{r.w}</td>
                  <td>{r.l}</td>
                  <td>{r.otl}</td>
                  <td>
                    <b>{r.pts}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="fx-muted">
            Vacant slots use generated teammates. Each season reuses the roster from the current
            folder. Career rights and contracts stay unchanged.
          </p>
          {!!excluded && <p>{excluded} matching career records excluded in this league.</p>}
          {!!rejected && (
            <p>{rejected} unmatched or conflicting entries skipped across local leagues.</p>
          )}
        </Panel>
      </Grid>
    </div>
  );
}
