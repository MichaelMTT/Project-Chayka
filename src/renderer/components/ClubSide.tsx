import { clubResult, seasonThrough } from "../models/gameContext.mjs";
import { nameParts } from "../models/nhlClubs.mjs";
import type { League } from "../types";
import { fitName } from "../models/matchStyle";
import { Crest } from "./Artwork";

/** One half of a split panel: crest, nickname, record and the last five results. */
export function ClubSide({ d, team, preseason }: { d: League; team: number; preseason: boolean }) {
  const { place, nickname } = nameParts(d.teams[team]);
  const { simulationDate, season: { games } } = d.overview;
  const last = games.filter((g) => g.preseason === preseason && clubResult(g, team) && (!simulationDate || g.day <= simulationDate)).at(-1);
  const season = last && seasonThrough(games, last, team);
  const record = preseason ? season : d.overview.season.records.find((r) => r.team === team);
  return (
    <>
      <Crest d={d} team={team} />
      <span className="club-name">
        <span>{place}</span>
        <strong style={fitName(nickname)}>{nickname}</strong>
        <span className="club-line">
          <b>{record ? `${record.wins}–${record.losses}–${record.otl}` : "0–0–0"}</b>
          {record && !preseason && <span>{record.points} points</span>}
          <span className="form-pips" aria-label="Last five games, newest last">
            {season?.games.slice(-5).map((g) => {
              const { outcome } = clubResult(g, team)!;
              return <i key={g.day} data-outcome={outcome}>{outcome === "OTL" ? "OT" : outcome}</i>;
            })}
          </span>
        </span>
      </span>
    </>
  );
}
