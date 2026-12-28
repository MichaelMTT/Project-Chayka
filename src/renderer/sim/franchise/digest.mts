import { fitForLineup, lineupSpot } from "./advice.mts";
import { addDays, clubOf, shortDate } from "./core.mts";
import { repairLines } from "./lines.mts";
import { medical } from "./medical.mts";
import { aroundLeague } from "./subjects.mts";
import type { League, News, Player } from "./types.mts";

export type ClubNews = News & { messageIds?: number[] };
const updates = [
  [" is healthy", "Healthy"],
  [" needs more time", "Needs more time"],
  [" is hurt", "Hurt"],
] as const;
type Update = (typeof updates)[number][1];
type Entry = { n: News; p: Player; update: Update };
const lastName = (p: Player) => p.name.trim().split(/\s+/).at(-1)!;
const newer = (a: News, b: News) => a.date > b.date || (a.date === b.date && a.id > b.id);

function report(week: string, entries: Entry[]): ClubNews {
  const newest = entries.reduce((a, b) => (newer(b.n, a.n) ? b : a)).n;
  const latest = new Map<string, Entry>();
  for (const entry of entries) {
    const previous = latest.get(entry.p.id);
    if (!previous || newer(entry.n, previous.n)) latest.set(entry.p.id, entry);
  }
  const shown = [...latest.values()];
  const names = new Map<string, number>();
  for (const { p } of shown) {
    const last = lastName(p);
    names.set(last, (names.get(last) ?? 0) + 1);
  }
  return {
    id: newest.id,
    date: newest.date,
    kind: "Injury",
    title: `Medical report, week of ${shortDate(week)}`,
    body: updates
      .flatMap(([, label]) => {
        const players = shown
          .filter((e) => e.update === label)
          .map(({ p }) => (names.get(lastName(p))! > 1 ? p.name : lastName(p)));
        return players.length ? [`${label}: ${players.join(", ")}.`] : [];
      })
      .join(" "),
    read: entries.every(({ n }) => n.read),
    messageIds: entries.map(({ n }) => n.id),
  };
}

/** The Home list. A report takes the position of its newest message. */
export function digest(l: League): ClubNews[] {
  const list = l.news.filter((n) => !aroundLeague(n));
  const weeks = new Map<string, Entry[]>();
  const weekByMessage = new Map<number, string>();
  const injuries: Entry[] = [];
  const latest = new Map<string, News>();
  for (const n of list) {
    if (n.kind !== "Injury" || !n.playerId) continue;
    const p = l.players[n.playerId];
    const update = updates.find(([suffix]) => n.title.endsWith(suffix))?.[1];
    if (!p || !update) continue;
    injuries.push({ n, p, update });
    const previous = latest.get(p.id);
    if (update !== "Needs more time" && (!previous || newer(n, previous))) latest.set(p.id, n);
  }
  const club = clubOf(l, l.user);
  for (const { n, p, update } of injuries) {
    if (
      update === "Hurt" &&
      latest.get(p.id) === n &&
      p.clubId === l.user &&
      (medical(l, p)?.main.days ?? 0) > 7 &&
      (lineupSpot(club.lines, p.id) ||
        lineupSpot(repairLines(fitForLineup(l, [p]), club).lines, p.id))
    )
      continue;
    const day = new Date(n.date).getUTCDay();
    const week = addDays(n.date, -((day + 6) % 7));
    const entries = weeks.get(week) ?? [];
    entries.push({ n, p, update });
    weeks.set(week, entries);
    weekByMessage.set(n.id, week);
  }
  const reports = new Map<string, ClubNews>();
  for (const [week, entries] of weeks)
    if (entries.length > 1) reports.set(week, report(week, entries));
  return list.flatMap((n) => {
    const grouped = reports.get(weekByMessage.get(n.id) ?? "");
    return grouped ? (grouped.id === n.id ? [grouped] : []) : [n];
  });
}
