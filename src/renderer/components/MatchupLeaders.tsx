import React from "react";
import type { League, Player } from "../types";
import { Avatar } from "./Artwork";
import { FitName } from "./FitName";
import { decimal } from "./PlayerSpotlight";

export type BrowsePlayer = (team?: number, player?: Player) => void;

export function MatchupLeaders({ d, teamIds, league, gameType, browse }: {
  d: League; teamIds: number[]; league: number; gameType: number; browse: BrowsePlayer;
}) {
  const pool = d.players.flatMap((player) => player.stats.filter((s) =>
    s.year === d.overview.year && s.league === league &&
    s.game_type === gameType && teamIds.includes(s.team) && (s.values.gp ?? 0) > 0
  ).map((stat) => ({ player, stat })));
  return <div className="matchup-leaders" aria-label="Scoring leaders">
    {[["points", "Points"], ["goals", "Goals"], ["assists", "Assists"], ["save_pct", "Save %"]].map(([key, label]) => (
      <div className="matchup-leader-row" key={key}>
        {teamIds.map((team, index) => {
          const leader = pool.filter(({ stat }) => stat.team === team && stat.goalie === (key === "save_pct") && stat.values[key] != null)
            .sort((a, b) => b.stat.values[key]! - a.stat.values[key]! || a.player.name.localeCompare(b.player.name))[0];
          return <React.Fragment key={team}>
            {index === 1 && <small className="matchup-metric">{label}</small>}
            {leader ? <button className={index ? "matchup-right-player" : "matchup-left-player"} onClick={() => browse(team, leader.player)}>
              <Avatar p={leader.player} /><FitName name={leader.player.name} /><b>{decimal(key, leader.stat.values[key])}</b>
            </button> : <span className="matchup-unavailable">—</span>}
          </React.Fragment>;
        })}
        {teamIds.length === 1 && <small className="matchup-metric">{label}</small>}
      </div>
    ))}
  </div>;
}
