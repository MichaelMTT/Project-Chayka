import { fmt, goalie } from "../models/format";
import type { Player, Stat } from "../types";

export function StatSnapshot({ player, values }: { player: Player; values?: Stat["values"] }) {
  const goalie = player.position === "G";
  const fields = goalie
    ? [["gp", "GP"], ["wins", "W"], ["save_pct", "SV%"], ["gaa", "GAA"]]
    : [["gp", "GP"], ["goals", "G"], ["assists", "A"], ["points", "PTS"]];
  return <div className="stat-snapshot">{fields.map(([key, label]) => (
    <div key={key}><small>{label}</small><strong>{fmt(key, values?.[key] ?? null)}</strong></div>
  ))}</div>;
}
