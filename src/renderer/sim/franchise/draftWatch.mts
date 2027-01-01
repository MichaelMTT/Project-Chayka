import type { League, Player } from "./types.mts";
import { validAppearances } from "./appearances.mts";
import { firstDraft } from "./draftEligibility.mts";
import { leagueOfTeam } from "./world.mts";

// Editorial threshold for an analyst's question, never a projection or a draft grade.
// Use complete stints in the same competition. No mixing junior and senior scoring.
export function draftWatch(l: League, p: Player, draftDate: string) {
  const year = l.season + 1;
  if (
    p.real ||
    p.estimatedBirth ||
    p.position === "G" ||
    p.drafted?.year !== year ||
    firstDraft(p.birth) !== year ||
    !p.appearances ||
    !validAppearances(p.appearances, l.season, draftDate)
  )
    return;
  let competition;
  const totals = [];
  for (const season of [l.season - 1, l.season]) {
    let games = 0,
      points = 0;
    for (const [s, league, club, days, box] of p.appearances) {
      if (s !== season) continue;
      if (!box || box.length !== 2) return;
      const source = leagueOfTeam(club);
      if (
        !source ||
        !source.about.startsWith("Junior,") ||
        source.id !== league ||
        (competition && competition.id !== source.id)
      )
        return;
      competition = source;
      games += days.length;
      points += box[0] + box[1];
    }
    if (games < 30 || points < games * 1.5) return;
    totals.push({ points, games });
  }
  if (!competition) return;
  const [last, now] = totals;
  return (
    "Prospect Watch: " +
    p.name +
    " followed " +
    last.points +
    " points in " +
    last.games +
    " games with " +
    now.points +
    " in " +
    now.games +
    " in the " +
    competition.name +
    ". Generational talent? Two big seasons start that debate. Now let's see what translates against pros."
  );
}
