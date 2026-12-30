import { addDays, clubOf, daysBetween, shortDate } from "./core.mts";
import { seasonDates } from "./create.mts";
import { points, standings } from "./records.mts";
import { feed } from "./social.mts";
import type { Subject } from "./subjects.mts";
import type { Game, League } from "./types.mts";

/** What runs along the bottom of the window. Read from the career, in the order of a sports broadcast. */
export type Item = { id: string; about?: Subject; playerId?: string; clubId?: string } & (
  { game: Game } | { text: string; strong?: string }
);
export type Section = { name: string; items: Item[] };
/** Moves worth a line. Recalls and assignments happen every day. */
const told = ["Trade", "Signing", "Extension", "Waiver claim", "Suspension", "Buyout", "Draft"];

export function ticker(l: League): Section[] {
  const last = l.schedule.reduce((d, g) => (g.result && g.date > d ? g.date : d), "");
  const recent = last && daysBetween(last, l.date) <= 7;
  const played = recent ? l.schedule.filter((g) => g.result && g.date === last) : [];
  const out: Section[] = [
    { name: last && shortDate(last), items: played.map((game) => ({ id: game.id, game })) },
  ];
  const week = addDays(l.date, -7);
  out.push({
    name: "Moves",
    items: l.moves
      .filter((m) => m.date >= week && told.includes(m.kind))
      .slice(0, 8)
      .map((m, i) => ({
        id: `move-${i}-${m.date}`,
        clubId: m.clubs[0],
        text: `${m.kind}: ${m.text}`,
        about: { kind: "page", page: "Trades", tab: "Log" },
      })),
  });
  if (["Regular season", "Playoffs"].includes(l.phase)) {
    const list = Object.entries(l.phase === "Playoffs" ? l.playoffStats : l.stats)
      .filter(([id, s]) => l.players[id] && s.gp)
      .map(([id, s]) => ({ p: l.players[id], s }));
    const best = (name: string, of: (s: (typeof list)[number]["s"]) => number): Item[] =>
      [...list]
        .filter((x) => of(x.s) > 0)
        .sort((a, b) => of(b.s) - of(a.s) || a.s.gp - b.s.gp || (a.p.id < b.p.id ? -1 : 1))
        .slice(0, 3)
        .map(({ p, s }) => ({
          id: name + p.id,
          playerId: p.id,
          text: p.name,
          strong: `${of(s)} ${name}`,
        }));
    out.push({ name: "Leaders", items: [...best("points", points), ...best("goals", (s) => s.g)] });
  }
  if (l.phase === "Regular season")
    out.push({
      name: "Standings",
      items: standings(l)
        .filter((r) => r.gp)
        .slice(0, 5)
        .map((r, i) => ({
          id: "place-" + r.clubId,
          clubId: r.clubId,
          text: `${i + 1}. ${clubOf(l, r.clubId).nickname || clubOf(l, r.clubId).city}`,
          strong: `${r.pts} points`,
          about: { kind: "page", page: "League", tab: "Standings" },
        })),
    });
  const d = seasonDates(l.season);
  const ahead: [string, string, Subject][] = [
    [d.deadline, "the trade deadline", { kind: "page", page: "Trades", tab: "Trade" }],
    [d.playoffs, "the playoffs", { kind: "page", page: "League", tab: "Playoffs" }],
    [d.draft, "the draft", { kind: "page", page: "Draft" }],
    [d.market, "free agency", { kind: "page", page: "Free agents", tab: "Available" }],
    [d.camp, "training camp", { kind: "page", page: "Calendar" }],
  ];
  out.push({
    name: "Ahead",
    items: ahead
      .filter(([date]) => date > l.date)
      .slice(0, 2)
      .map(([date, what, about]) => {
        const n = daysBetween(l.date, date);
        return { id: what, about, text: `Until ${what}`, strong: `${n} day${n > 1 ? "s" : ""}` };
      }),
  });
  out.push({
    name: "Social",
    items: feed(l)
      .filter((p) => !p.meme && p.date >= week && p.text.length < 150)
      .slice(0, 4)
      .map((p) => ({
        id: "social-" + p.id,
        strong: p.who.handle,
        text: p.text,
        about: { kind: "page", page: "Social" },
      })),
  });
  return out.filter((s) => s.items.length);
}
