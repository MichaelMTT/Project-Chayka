import { clubName, seasonLabel } from "../franchise/core.mts";
import { threes } from "../franchise/records.mts";
import type { League, Player } from "../franchise/types.mts";
import { alpine, offerAbroad, placeAbroad } from "../franchise/abroad.mts";
import { Sure } from "./Sure";
import { act } from "./store";
import { inWorld, leagueOf, leagueOfTeam, teamOf, worldLines } from "../franchise/world.mts";
import { observedRate, seasonAge, worldProgress } from "../franchise/worldProgress.mts";
import { Team } from "./bits";
import { affiliation } from "../franchise/backgroundIndex.mts";
import { plain } from "../franchise/art.mts";
import { useArt } from "./art";
import { Picture, Crest, Empty } from "./parts";
import { useCatalogue, visitTeam, visitLeague } from "./world";
import { openClub, openWorld } from "./store";
import { Panel } from "./Layout";

function Badge({ name }: { name: string }) {
  const file = useArt((s) => s.art?.logos.get(plain(name)));
  return (
    <Picture file={file} size={24} className="fx-crest fx-logo">
      {null}
    </Picture>
  );
}
// An affiliation can point outside this career's selected leagues. Only link exact,
// unique catalogue matches. The current simulated team and NHL rights remain separate.
function LocalAffiliation({ l, league, club }: { l: League; league: string; club: string }) {
  const entries = useCatalogue(l).filter((e) => e.name === league);
  const entry = entries.length === 1 ? entries[0] : undefined;
  const clubs = entry?.teams.filter((t) => t.name === club);
  const team = clubs?.length === 1 ? clubs[0] : undefined;
  return (
    <div className="fx-actions">
      Local listing ·{" "}
      {entry ? (
        <button className="fx-name" onClick={() => visitLeague(entry)}>
          {league}
        </button>
      ) : (
        league
      )}
      <Badge name={club} />
      {entry && team ? (
        <button className="fx-name" onClick={() => visitTeam(entry, team)}>
          {club}
        </button>
      ) : (
        <strong>{club}</strong>
      )}
    </div>
  );
}
export function WorldClubs({ l, p }: { l: League; p: Player }) {
  const source = useArt((s) => s.background);
  if (l.realCompetitions || !inWorld(l, p)) return null;
  const local = !p.abroad && affiliation(l, p, source);
  const offer = offerAbroad(l, p);
  const rights =
    p.status === "rights" && !p.contract && p.clubId
      ? l.clubs.find((c) => c.id === p.clubId)
      : null;
  const team = teamOf(p);
  return (
    <div data-affiliation>
      {local && <LocalAffiliation l={l} {...local} />}
      <div className="fx-actions">
        {local ? "Career games for" : "Plays for"} <Badge name={team} />
        <Team name={team} league={leagueOf(p).id} />{" "}
        <button className="fx-name" onClick={() => openWorld(leagueOf(p).id)}>
          {leagueOf(p).name}
        </button>
      </div>
      {p.abroad && <p>One season abroad. An NHL signing ends the agreement immediately.</p>}
      {offer && (
        <Sure
          ask={
            "Join " +
            offer +
            " in the fictional Alpine Pro League for this season? You keep signing rights. An NHL contract ends the stay."
          }
          yes="Accept offer"
          run={() =>
            act((o) => placeAbroad(o, p.id, offer), "Joined " + offer + " for one season.")
          }
        >
          Offer abroad · {offer}
        </Sure>
      )}
      {rights && (
        <div className="fx-actions">
          Rights belong to{" "}
          <button className="fx-name" onClick={() => openClub(rights.id)}>
            <span className="fx-club">
              <Crest club={rights} size={24} />
              {clubName(rights)}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
function Trend({ l, p }: { l: League; p: Player }) {
  const result = worldProgress(l, p);
  if ("reason" in result)
    return (
      <p className="fx-muted">
        Production trend unknown. Not enough evidence. {result.reason} Age on Oct 1.
      </p>
    );
  const { before, after, position, minGames, minShots, minPeers } = result;
  const goalie = p.position === "G";
  const show = (n: number) => (goalie ? threes(n) : n.toFixed(2));
  const gapStep = (n: number) => Math.round(n * (goalie ? 1000 : 100));
  const direction =
    before.gap == null || after.gap == null
      ? "Unknown"
      : gapStep(after.gap) > gapStep(before.gap)
        ? "Up vs peers"
        : gapStep(after.gap) < gapStep(before.gap)
          ? "Down vs peers"
          : "Level vs peers";
  const gap = (n: number) =>
    (n > 0 ? "+" : "") + (goalie ? (100 * n).toFixed(1) + " pp" : n.toFixed(2));
  return (
    <div className="fx-muted">
      <p>
        <strong>Production trend · {direction}</strong>
        <br /> {goalie ? "SV%" : "P/GP"} {show(before.rate)} → {show(after.rate)} &middot;{" "}
        {before.gap === null || after.gap === null ? (
          "Too few peers to compare."
        ) : (
          <>
            vs peers {gap(before.gap)} → {gap(after.gap)}
          </>
        )}
      </p>
      <details>
        <summary>How to read these rates</summary>
        <p>
          Age on Oct 1. A comparison needs at least {minPeers} other saved players in this league of
          the same age and current position group ({position}). Each needs {minGames} GP (a quarter
          of the schedule){goalie && " and " + minShots + " shots"}. Peer counts {before.count} →{" "}
          {after.count}.
        </p>
        <p>
          {goalie
            ? "Gaps are percentage points above or below the pooled save rate."
            : "Gaps are points per game above or below the pooled scoring rate."}{" "}
          Usage and opponent strength vary. These results do not measure skill growth.
        </p>
      </details>
    </div>
  );
}
export function WorldProgress({ l, p }: { l: League; p: Player }) {
  const lines = worldLines(l, p),
    now = !l.realCompetitions && inWorld(l, p);
  if (!lines.length && !now) return null;
  const goalie = p.position === "G";
  return (
    <Panel
      title={
        p.abroad || lines.some((s) => alpine.clubs.includes(s.team))
          ? "Outside leagues"
          : "Junior and college"
      }
    >
      <WorldClubs l={l} p={p} />
      {lines.length ? (
        <div data-world-progress>
          <Trend l={l} p={p} />
          <div className="sheet fx-sheet">
            <table aria-label="Junior and college seasons">
              <thead>
                <tr>
                  {[
                    "Season",
                    "Age",
                    "GP",
                    ...(goalie ? ["W", "SA", "GA", "SV%"] : ["G", "A", "PTS", "P/GP"]),
                    "Club",
                    "League",
                  ].map((h) => (
                    <th key={h} data-text={["Season", "Club", "League"].includes(h)}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lines.map((s) => {
                  const league = leagueOfTeam(s.team);
                  return (
                    <tr key={s.season + s.team}>
                      <td>{seasonLabel(s.season)}</td>
                      <td>{p.estimatedBirth ? "—" : seasonAge(p, s.season)}</td>
                      <td>{s.gp}</td>
                      {(goalie
                        ? [s.w, s.sa, s.ga, threes(observedRate(s, true))]
                        : [s.g, s.a, s.g + s.a, observedRate(s, false)?.toFixed(2)]
                      ).map((v, i) => (
                        <td key={i}>{v ?? "—"}</td>
                      ))}
                      <td data-text>
                        {league ? <Team name={s.team} league={league.id} /> : s.team}
                      </td>
                      <td data-text>
                        {league ? (
                          <button className="fx-name" onClick={() => openWorld(league.id)}>
                            {league.name}
                          </button>
                        ) : (
                          "Unknown"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <Empty>Production trend unknown. Not enough evidence. No games yet.</Empty>
      )}
    </Panel>
  );
}
