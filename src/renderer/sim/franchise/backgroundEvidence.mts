import { groupDates, secondPhase } from "./czechGroups.mts";
import { recordHome } from "./czechHome.mts";
import { czechELJ } from "./czechELJ.mts";
import { registerJunior, reviewCover } from "./domesticSelection.mts";
import { collegeRecorder } from "./collegeSeason.mts";
import { destination } from "./draftEligibility.mts";
import { verifiedName } from "./realLeagues.mts";
import { plain } from "./art.mts";
import { appearance } from "./appearances.mts";
import { eligibleBackground } from "./backgroundIndex.mts";
import { backgroundCalendar, backgroundSeason, firstSwedenRound } from "./backgroundRounds.mts";
import { atCup } from "./cup.mts";
import { loaded } from "./database.mts";
import { available, type WorldData } from "./hockeyWorld.mts";
import { directory, options } from "./rosterDirectory.mts";
import type { League, AppearanceTotals } from "./types.mts";

// Run once per advance. Cache the schedule, never a club roster. No source rows
// or images go into a save. A legacy career starts observing on its next day.
export function backgroundRecorder(data: WorldData = {}) {
  const college = collegeRecorder();
  const fields = new Map<string, string>();
  const claims = new Map<string, { league: string; team: string } | null>();
  let season: number | undefined;
  let elj: ReturnType<typeof options>[number]["field"];
  const calendar = new Map<string, ReturnType<typeof options>>();
  return (l: League) => {
    if (
      !l.realCompetitions ||
      l.date < firstSwedenRound(l.season) ||
      l.date > l.season + 1 + "-03-28"
    )
      return;
    college(l);
    if (season !== l.season) {
      calendar.clear();
      elj = undefined;
      fields.clear();
      season = l.season;
      // Resolve cross-league conflicts before selecting today's fixtures. A
      // Results-only or idle club may also claim this identity. It gets no stats.
      const sources = available(l, data);
      claims.clear();
      for (const e of sources)
        for (const c of e.field?.clubs ?? [])
          for (const r of c.players) {
            const link = r.link;
            if (link?.career !== l.id || link.season !== String(season)) continue;
            const p = l.players[link.player];
            if (
              !p ||
              p.birth !== r.birth ||
              p.position !== r.position ||
              plain(p.name) !== plain(r.name)
            )
              continue;
            const team = verifiedName(e.name, c.name);
            claims.set(p.id, claims.has(p.id) || !team ? null : { league: e.name, team });
          }
      for (const e of loaded(options(sources, true), l)) {
        if (e.field?.name === czechELJ) elj = e.field;
        if (!e.field || e.trimmed) continue;
        fields.set(e.name, e.id);
        const dates = backgroundCalendar(season, e.field, l.eljHome).dates;
        for (const date of e.name === czechELJ ? [...dates, ...groupDates(season)] : dates) {
          const group = calendar.get(date) ?? [];
          group.push(e);
          calendar.set(date, group);
        }
      }
    }
    if (elj && l.date === season + 1 + "-02-20") recordHome(l, elj);
    const due = calendar.get(l.date);
    if (!due) return reviewCover(l, claims);
    const away = atCup(l, l.date);
    const played = new Map<string, [string, string, AppearanceTotals] | null>();
    for (const { field } of directory(due, l)) {
      if (!field) continue;
      const eligible = eligibleBackground(l, field);
      const linked = eligible.clubs.flatMap((c) =>
        c.players.filter((r) => r.link?.career === l.id && r.link.season === String(l.season)),
      );
      if (!linked.length) continue;
      const later = field.name === czechELJ && l.date > season + 1 + "-02-20";
      const stats = later
        ? secondPhase(l, eligible, backgroundSeason(l, eligible), true)?.stats
        : backgroundSeason(l, eligible, true).stats;
      if (!stats) continue;
      for (const r of linked) {
        const id = r.link!.player,
          s = stats.get(r.id),
          p = l.players[id];
        if (
          !p ||
          p.contract ||
          p.ahlDeal ||
          p.estimatedBirth ||
          (p.worldOrigin && p.worldOrigin.date > l.date) ||
          p.birth !== r.birth ||
          p.position !== r.position ||
          away.has(id) ||
          (p.status !== "rights" && p.status !== "pool") ||
          !s?.gp
        )
          continue;
        const claim = claims.get(id),
          team = field.clubs.find((c) => c.id === s.team)!.name;
        if (claim !== undefined) {
          const saved = p.worldOrigin && destination(l, p);
          if (
            !claim ||
            claim.league !== field.name ||
            claim.team !== verifiedName(field.name, team) ||
            (saved && (saved.league !== claim.league || saved.team !== claim.team))
          )
            continue;
        }
        played.set(
          id,
          played.has(id)
            ? null
            : [field.name, team, p.position === "G" ? [s.g, s.a, s.sa!, s.ga!, s.w!] : [s.g, s.a]],
        );
      }
    }
    for (const [id, where] of played)
      if (where) {
        const p = l.players[id];
        appearance(p, l.season, l.date, ...where);
        if (!claims.has(id)) registerJunior(l, p, where[0], where[1], fields);
      }
    reviewCover(l, claims);
  };
}
