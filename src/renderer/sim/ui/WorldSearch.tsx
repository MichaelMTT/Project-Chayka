import { matches } from "../franchise/filters.mts";
import type { League } from "../franchise/types.mts";
import { LeagueMark, TeamMark, useCatalogue, visitLeague, visitTeam } from "./world";

/** Mounted only during a search. No season statistics are computed here. */
export function WorldSearch({
  l,
  query,
  clear,
  empty,
}: {
  l: League;
  query: string;
  clear: () => void;
  empty: boolean;
}) {
  const list = useCatalogue(l).filter((e) => e.kind !== "main" && e.kind !== "affiliate");
  const leagues = list.filter((e) => matches(e.name, query)).slice(0, 3);
  const teams = list
    .flatMap((e) => e.teams.filter((t) => matches(t.name, query)).map((t) => ({ e, t })))
    .slice(0, 3);
  if (!leagues.length && !teams.length)
    return empty ? <p>No matching players, teams or leagues</p> : null;
  return (
    <>
      {leagues.map((e) => (
        <button
          key={e.id}
          onClick={() => {
            clear();
            visitLeague(e);
          }}
        >
          <LeagueMark l={l} e={e} size={32} />
          <strong>{e.name}</strong>
          <span>Hockey World</span>
        </button>
      ))}
      {teams.map(({ e, t }) => (
        <button
          key={JSON.stringify([e.id, t.id])}
          onClick={() => {
            clear();
            visitTeam(e, t);
          }}
        >
          <TeamMark l={l} e={e} team={t} size={32} />
          <strong>{t.name}</strong>
          <span>{e.name}</span>
        </button>
      ))}
    </>
  );
}
