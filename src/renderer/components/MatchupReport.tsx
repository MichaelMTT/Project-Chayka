import type { League, Player } from "../types";
import { clubSample, type Fixture } from "../models/matchupModel.mjs";
import { Crest } from "./Artwork";

export function MatchupReport({
  d,
  game,
  browse,
}: {
  d: League;
  game: Fixture;
  browse: (team: number, player: Player) => void;
}) {
  return (
    <>
      <p>
        {game.day} · NHL · {game.preseason ? "Preseason" : "Regular season"} ·
        Through {d.overview.simulationDate ?? "latest save"}
      </p>
      <div className="grid grid-cols-2 gap-4 my-4">
        {[1, 0].map((i) => {
          const team = game.teams[i],
            sample = clubSample(d, team, 0, game.preseason ? 9 : 0);
          return (
            <section key={team} className="p-4 min-w-0">
              <header className="flex items-center gap-3">
                <Crest d={d} team={team} />
                <div>
                  <small>{i ? "Away" : "Home"}</small>
                  <h2>{d.teams[team]}</h2>
                </div>
              </header>
              <h3 className="mt-4">Last five · newest first</h3>
              {sample.recent.length ? (
                <div className="flex flex-wrap gap-2 my-2">
                  {sample.recent.map((g, j) => (
                    <span
                      key={j}
                      title={g.day + " · " + d.teams[g.opponent]}
                      className="rounded border px-2 py-1"
                    >
                      {g.outcome} {g.gf}–{g.ga}
                      {g.finish === "REG" ? "" : " " + g.finish}
                    </span>
                  ))}
                </div>
              ) : (
                <p>No completed games in this stage.</p>
              )}
              <h3 className="mt-4">Scoring leaders</h3>
              {(["points", "goals", "assists"] as const).map((k) => (
                <div key={k} className="my-2 flex flex-wrap items-center gap-2">
                  <small className="uppercase">{k}</small>
                  {sample[k].length
                    ? sample[k].map(({ player, v }) => (
                        <button
                          key={player.offset}
                          onClick={() => browse(team, player)}
                        >
                          {player.name} · {v[k]}
                        </button>
                      ))
                    : "Unavailable"}
                </div>
              ))}
              <h3 className="mt-4">Goalies · by appearances</h3>
              {sample.goalies.length ? (
                <table>
                  <thead>
                    <tr>
                      {["Player", "GP", "W–L–OTL", "SV%", "SA"].map((s) => (
                        <th key={s}>{s}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sample.goalies.map(({ player, v }) => (
                      <tr key={player.offset}>
                        <td>
                          <button onClick={() => browse(team, player)}>
                            {player.name}
                          </button>
                        </td>
                        <td>{v.gp}</td>
                        <td>
                          {[v.wins, v.losses, v.otl]
                            .map((x) => x ?? "—")
                            .join("–")}
                        </td>
                        <td>{v.save_pct?.toFixed(3) ?? "—"}</td>
                        <td>{v.shots_against ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p>No goalie appearances available.</p>
              )}
            </section>
          );
        })}
      </div>
      <p>
        Totals follow the club on each stat line. Players who changed clubs can
        appear on both sides. Goalies shown are not confirmed starters.
      </p>
    </>
  );
}
