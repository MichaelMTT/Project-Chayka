import type { League } from "../types";
export type Fixture = League["overview"]["season"]["games"][number];
export function clubSample(
  d: League,
  team: number,
  league: 0 | 1,
  gameType: 0 | 9,
) {
  const year = d.overview.year;
  const rows = d.players.flatMap((player) =>
    player.stats
      .filter(
        (s) =>
          year != null &&
          s.team === team &&
          s.league === league &&
          s.year === year &&
          s.game_type === gameType &&
          (s.values.gp ?? 0) > 0,
      )
      .map((s) => ({ player, goalie: s.goalie, v: s.values })),
  );
  function best(key: "points" | "goals" | "assists") {
    const eligible = rows.filter((r) => !r.goalie && r.v[key] != null);
    const high = Math.max(...eligible.map((r) => r.v[key]!));
    return eligible
      .filter((r) => r.v[key] === high)
      .sort((a, b) => a.player.name.localeCompare(b.player.name));
  }
  const goalies = rows
    .filter((r) => r.goalie)
    .sort(
      (a, b) => b.v.gp! - a.v.gp! || a.player.name.localeCompare(b.player.name),
    );
  const recent =
    league === 0
      ? d.overview.season.games
          .filter(
            (g) =>
              g.teams.includes(team) &&
              g.preseason === (gameType === 9) &&
              g.result &&
              (!d.overview.simulationDate ||
                g.day <= d.overview.simulationDate),
          )
          .sort((a, b) => b.day.localeCompare(a.day))
          .slice(0, 5)
          .map((g) => {
            const r = g.result!,
              home = g.teams[0] === team;
            const [gf, ga] = home ? [r.home, r.away] : [r.away, r.home];
            return {
              day: g.day,
              opponent: g.teams[home ? 1 : 0],
              gf,
              ga,
              finish: r.finish,
              outcome:
                gf === ga
                  ? "T"
                  : gf > ga
                    ? "W"
                    : r.finish === "REG"
                      ? "L"
                      : "OTL",
            };
          })
      : [];
  return {
    points: best("points"),
    goals: best("goals"),
    assists: best("assists"),
    goalies,
    recent,
  };
}
