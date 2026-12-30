import { seasonLabel } from "../franchise/core.mts";
import { threes } from "../franchise/records.mts";
import type { League, Player } from "../franchise/types.mts";
import { inWorld, leagueOf, leagueOfTeam, teamOf, worldLines } from "../franchise/world.mts";
import { observedRate, seasonAge, worldProgress } from "../franchise/worldProgress.mts";
import { Team } from "./bits";
import { Panel } from "./Layout";
import { Empty } from "./parts";
import { openWorld } from "./store";

function Trend({ l, p }: { l: League; p: Player }) {
  const result = worldProgress(l, p);
  if ("reason" in result)
    return <p className="fx-muted">Production trend unknown. {result.reason} Age on Oct 1.</p>;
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
    now = inWorld(l, p);
  if (!lines.length && !now) return null;
  const goalie = p.position === "G";
  return (
    <Panel title="Junior and college">
      {now && (
        <p className="fx-muted">
          Plays for <Team name={teamOf(p)} /> in the{" "}
          <button className="fx-name" onClick={() => openWorld(leagueOf(p).name)}>
            {leagueOf(p).name}
          </button>
          .
        </p>
      )}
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
                {lines.map((s) => (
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
                    <td data-text>{leagueOfTeam(s.team) ? <Team name={s.team} /> : s.team}</td>
                    <td data-text>{leagueOfTeam(s.team)?.name ?? "Unknown"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <Empty>Production trend unknown. No games yet.</Empty>
      )}
    </Panel>
  );
}
