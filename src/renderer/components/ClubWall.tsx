import { clubGroups, LEAGUES } from "../models/leagueMap.mts";
import type { League } from "../types";
import { Crest } from "./Artwork";

/** Picks the league first, then one of its clubs. */
export function LeaguePicker({ value, set, values = [...LEAGUES, "All"] }: { value: string; set: (league: string) => void; values?: string[] }) {
  return <div className="segmented" role="group" aria-label="League">
    {values.map((name) => <button key={name} aria-pressed={value === name} onClick={() => set(name)}>{name === "All" ? "Everyone" : name}</button>)}
  </div>;
}

/** Every club in a league as its crest. Selecting one again shows the whole league. */
export function ClubWall({ d, league, team, pick }: { d: League; league: string; team: number | null; pick: (team: number | null) => void }) {
  const groups = clubGroups(d, league);
  if (!groups.length) return null;
  return <div className="club-wall" data-picked={team !== null} data-groups={groups.length}>
    {groups.map((group) => <div key={group.name} role="group" aria-label={group.name || league + " clubs"}>
      {group.name && <span>{group.name}</span>}
      <div>{group.clubs.map((id) => <button key={id} title={d.teams[id]} aria-label={d.teams[id]} aria-pressed={id === team} onClick={() => pick(id === team ? null : id)}>
        <i>{d.teams[id].split(/\s+/).map((w) => w[0]).join("").slice(0, 3)}</i><Crest d={d} team={id} />
      </button>)}</div>
    </div>)}
  </div>;
}

/** The selected club's crest, large and faint behind its table. */
export const Backdrop = ({ d, team }: { d: League; team: number | null }) =>
  team === null ? null : <div className="backdrop" aria-hidden key={team}><Crest d={d} team={team} /></div>;
