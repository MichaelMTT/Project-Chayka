import { useArt } from "../ui/art";
import { act, openPlayer } from "../ui/store";
import { enterMarket, recruitment, worldViewGrade } from "../franchise/worldRecruit.mts";
import { WorldControls } from "../ui/WorldWatch";
import { seasonLabel, shortDate } from "../franchise/core.mts";
import { seasonView, type Entry, type Listed, type WorldTeam } from "../franchise/hockeyWorld.mts";
import { threes } from "../franchise/records.mts";
import type { League } from "../franchise/types.mts";
import { Grid, Panel } from "../ui/Layout";
import { openTeam, openWorld } from "../ui/store";
import {
  Crumbs,
  ListedFace,
  PeopleTable,
  pointsOf,
  saveRate,
  TeamButton,
  TeamMark,
} from "../ui/world";

/** Someone in the local folder who is not in the career: what the folder says, and nothing more */
export function WorldPerson({
  l,
  e,
  team,
  r,
}: {
  l: League;
  e: Entry;
  team: WorldTeam;
  r: Listed;
}) {
  const source = useArt((s) => s.background),
    route = recruitment(l, e, r, source),
    grade = worldViewGrade(l, e, r, source);
  const goalie = r.position === "G",
    s = r.line;
  const mates = (seasonView(l, e).people ?? []).filter(
    (q) => q.team === team.id && (q.position === "G") === goalie,
  );
  const numbers: [string, React.ReactNode][] = [
    ["GP", s?.gp ?? 0],
    ...((goalie
      ? [
          ["W", s?.w ?? 0],
          ["SA", s?.sa ?? 0],
          ["GA", s?.ga ?? 0],
          ["SV%", threes(saveRate(r))],
        ]
      : [
          ["G", s?.g ?? 0],
          ["A", s?.a ?? 0],
          ["PTS", pointsOf(r)],
          ["P/GP", s?.gp ? (pointsOf(r) / s.gp).toFixed(2) : "—"],
        ]) as [string, React.ReactNode][]),
  ];
  return (
    <div className="fx-fill fx-world">
      <Crumbs e={e} team={team} here={r.name} />
      {/* The same card as every player page, with the whole head-and-shoulders photo. */}
      <header className="fx-card">
        <div className="fx-card-hero">
          <TeamMark l={l} e={e} team={team} size={420} />
          <div className="fx-card-art">
            <ListedFace r={r} size={230} />
          </div>
          <div className="fx-card-name">
            <p>
              <button className="fx-name" onClick={() => openTeam(team.id, e.id)}>
                {team.name}
              </button>
              <span>{r.position}</span>
            </p>
            <h1>{r.name}</h1>
            <dl>
              <div>
                <dt>Born</dt>
                <dd>
                  {r.birth ? `${shortDate(r.birth)} ${r.birth.slice(0, 4)}` : "Not listed"}
                  {r.age != null && `, age ${r.age}`}
                </dd>
              </div>
            </dl>
          </div>
        </div>
        <dl className="fx-card-facts">
          <div>
            <dt>Current team</dt>
            <dd>
              <TeamButton l={l} e={e} id={team.id} size={22} />
            </dd>
          </div>
          <div>
            <dt>League</dt>
            <dd>
              <button className="fx-name" onClick={() => openWorld(e.id)}>
                {e.name}
              </button>
            </dd>
          </div>
          <div>
            <dt>NHL rights</dt>
            <dd>Not listed</dd>
          </div>
        </dl>
      </header>
      <Grid cols="minmax(0,1fr) minmax(0,1.6fr)">
        <Panel title={`${seasonLabel(l.season)}, simulated`}>
          <div data-recruit>
            {route.player ? (
              <button onClick={() => openPlayer(route.player!.id)}>Open career profile</button>
            ) : route.ready && source ? (
              <button
                className="primary"
                data-negotiate
                onClick={() => {
                  let id = "";
                  if (
                    act((x) => {
                      const result = enterMarket(x, e, r, source);
                      id = result.id;
                      return result.league;
                    })
                  )
                    openPlayer(id);
                }}
              >
                Enter NHL market and negotiate
              </button>
            ) : null}
            <p>{route.reason}</p>
          </div>
          {grade && (
            <p data-league-grade>
              League OVR {grade.local} · modeled {e.name} grade.{" "}
              {grade.range
                ? "Projected NHL OVR " + grade.range + " · low confidence."
                : "Complete a scouting report for an NHL projection."}
            </p>
          )}
          <WorldControls l={l} e={e} r={r} />
          <dl className="fx-worldnumbers">
            {numbers.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <p className="fx-muted">
            Equal chances by role. Simulated totals do not establish ability or NHL eligibility. No
            verified contract, draft history or potential.
          </p>
        </Panel>
        <PeopleTable
          l={l}
          e={e}
          rows={mates}
          goalies={goalie}
          team={false}
          label={goalie ? "Goalies on the team" : "Skaters on the team"}
          empty=""
        />
      </Grid>
    </div>
  );
}
