import type { Game, League, RecordMark, SeasonLine } from "./types.mts";
import type { MatchReport } from "../engine/contract.mts";
import { byClub, recordKeys } from "./legacy.mts";

type Span = "game" | "season" | "career";
const labels = {
  points: "Points",
  g: "Goals",
  a: "Assists",
  gp: "Games played",
  w: "Goalie wins",
  so: "Shutouts",
  sv: "Saves",
};
type Key = keyof typeof labels;
const keys: Record<Span, Key[]> = {
  game: ["points", "g", "a", "sv"],
  season: ["points", "g", "a", "w", "so"],
  career: ["points", "g", "a", "gp", "w", "so"],
};
type Mark = RecordMark & { date?: string; clubId?: string };
export type RecordEvent = {
  id: string;
  date: string;
  gameId: string;
  clubId: string;
  playerId: string;
  playoffs: boolean;
  scope: "league" | "club";
  kind: "milestone" | "broken" | "tied";
  text: string;
  performance?: string;
};
type Counts = { from: number; g: number; a: number; w: number; gp: number; so: number };
type Table = Record<string, Counts>;
export type RecordLedger = {
  start: string;
  partial: boolean;
  season: number;
  current: Table;
  career: Table;
  lists: Record<string, Mark[]>;
  events: RecordEvent[];
};
const blank = (from: number): Counts => ({ from, g: 0, a: 0, w: 0, gp: 0, so: 0 });
function add(t: Counts, s: Pick<Counts, "g" | "a" | "w"> & Partial<Counts>) {
  t.g += s.g;
  t.a += s.a;
  t.w += s.w;
  t.gp += s.gp ?? 0;
  t.so += s.so ?? 0;
}
function totals(l: League, id: string, playoffs: boolean, line?: SeasonLine) {
  const p = l.players[id],
    sum = blank(l.season);
  const saved = p.totals?.[playoffs ? "playoffs" : "regular"];
  if (saved) {
    add(sum, saved);
    sum.from = saved.first;
  }
  for (const s of p.career)
    if (s.playoffs === playoffs && s.season < l.season) {
      add(sum, s);
      sum.from = Math.min(sum.from, s.season);
    }
  if (line) add(sum, line);
  return sum;
}
const scopeKey = (club: string | null, po: boolean) => JSON.stringify([club, po]);
const listKey = (scope: string, span: Span, k: Key) => scope + span + k;
const value = (s: Counts & { sv?: number }, k: Key) => (k === "points" ? s.g + s.a : (s[k] ?? 0));
// Replace a running total rather than recording each successive high as another season.
// A game mark belongs to one performance. Preserve everyone tied at the cut.
function place(book: RecordLedger, scope: string, span: Span, k: Key, m: Mark) {
  if (!m.value) return;
  const key = listKey(scope, span, k),
    list = (book.lists[key] ??= []);
  if (list.length >= 3 && m.value < list[2].value) return;
  const prev = list[0];
  const index = list.findIndex(
    (x) =>
      x.id === m.id &&
      (span === "career" || (x.to === m.to && (span === "season" || m.date === x.date))),
  );
  if (index >= 0) {
    if (list[index].value >= m.value) return;
    list.splice(index, 1);
  }
  const order = (a: Mark, b: Mark) =>
    b.value - a.value ||
    a.to - b.to ||
    (a.date ?? "").localeCompare(b.date ?? "") ||
    a.id.localeCompare(b.id);
  let lo = 0,
    hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (order(m, list[mid]) < 0) hi = mid;
    else lo = mid + 1;
  }
  list.splice(lo, 0, m);
  while (list.length > 3 && list[list.length - 1].value < list[2].value) list.pop();
  return prev;
}
function seed(l: League): RecordLedger {
  const b: RecordLedger = {
    start: l.date,
    partial: !!(
      l.history.length ||
      Object.keys(l.stats).length ||
      Object.keys(l.playoffStats).length ||
      Object.values(l.players).some(
        (p) => p.career.length || p.totals?.regular || p.totals?.playoffs,
      )
    ),
    season: l.season,
    current: {},
    career: {},
    lists: {},
    events: [],
  };
  if (!b.partial) return b;
  // Only recover what the previous save actually retained. Never use the final
  // club on a whole league line to infer who earned each part of it.
  for (const p of Object.values(l.players)) {
    for (const po of [false, true]) {
      const current = (po ? l.playoffStats : l.stats)[p.id],
        scope = scopeKey(null, po);
      const sum = totals(l, p.id, po, current);
      const last = Math.max(
        p.totals?.[po ? "playoffs" : "regular"]?.last ?? 0,
        ...p.career.filter((s) => s.playoffs === po).map((s) => s.season),
        current ? l.season : 0,
      );
      for (const k of keys.career)
        place(b, scope, "career", k, {
          id: p.id,
          name: p.name,
          from: sum.from,
          to: last,
          value: value(sum, k),
        });
      for (const s of current ? [...p.career, current] : p.career)
        if (s.playoffs === po)
          for (const k of keys.season)
            place(b, scope, "season", k, {
              id: p.id,
              name: p.name,
              from: s.season,
              to: s.season,
              value: k === "points" ? s.g + s.a : value({ ...s, from: s.season }, k),
            });
    }
    for (const [club, t] of Object.entries(p.served ?? {})) {
      const sum = blank(t.from);
      add(sum, t);
      b.career[scopeKey(club, false) + p.id] = sum;
    }
  }
  const archived = l.history[0]?.year === l.season;
  for (const [club, marks] of Object.entries(l.legacy?.records ?? {})) {
    for (const span of ["career", "season"] as const)
      for (const k of recordKeys)
        for (const m of marks[span][k] ?? [])
          place(b, scopeKey(club, false), span, k, { ...m, clubId: club });
  }
  if (!archived)
    for (const [club, players] of byClub(l))
      for (const [id, s] of players) {
        const p = l.players[id];
        if (!p) continue;
        const scope = scopeKey(club, false),
          idx = scope + id;
        for (const span of ["career", "season"] as const) {
          const sum = ((span === "career" ? b.career : b.current)[idx] ??= blank(l.season));
          add(sum, s);
          for (const k of recordKeys)
            place(b, scope, span, k, {
              id,
              name: p.name,
              clubId: club,
              from: sum.from,
              to: l.season,
              value: value(sum, k),
            });
        }
      }
  return b;
}

const milestones: Partial<Record<Key, number[]>> = {
  gp: [100, 250, 500, 750, 1000, 1250, 1500, 1750, 2000],
  points: [100, 250, 500, 750, 1000, 1250, 1500, 1750, 2000, 2500, 3000],
  g: [100, 250, 500, 600, 700, 800, 900, 1000],
  a: [100, 250, 500, 750, 1000, 1250, 1500],
  w: [100, 200, 300, 400, 500, 600, 700],
  so: [25, 50, 75, 100, 125],
};
const noteworthy: Record<Key, number> = { g: 3, a: 4, points: 5, sv: 40, gp: 1, w: 1, so: 1 };
// Snapshot only the counters needed to follow the game's official goalie decisions.
// Nothing is persisted until fileGame has accepted this result.
export function beforeRecords(l: League, game: Game, r: MatchReport) {
  const b = l.recordBook ?? seed(l),
    po = !!game.series,
    stats = po ? l.playoffStats : l.stats;
  const before = new Map<string, number>();
  for (const id of Object.keys(r.final.players))
    if (l.players[id]?.position === "G") before.set(id, stats[id]?.so ?? 0);
  let filed = false;
  return () => {
    if (filed || !game.result || l.level) return;
    filed = true;
    l.recordBook = b;
    if (l.season !== b.season) {
      b.current = {};
      b.season = l.season;
    }
    const events: RecordEvent[] = [];
    const pending = new Map<string, Mark | undefined>();
    const changes: {
      key: string;
      k: Key;
      span: Span;
      mark: Mark;
      clubId: string;
      team: boolean;
    }[] = [];
    for (const [id, s] of Object.entries(r.final.players)) {
      const p = l.players[id],
        clubId = p?.clubId,
        line = stats[id];
      if (!s.toi || !clubId || !line || (clubId !== game.home && clubId !== game.away)) continue;
      const side = Number(clubId === game.away);
      const one = {
        ...blank(l.season),
        gp: 1,
        g: s.g,
        a: s.a,
        sv: p.position === "G" ? Math.max(0, s.sa - s.ga) : 0,
        w: Number(
          p.position === "G" &&
            game.result.goalies?.[side] === id &&
            r.score[side] > r.score[1 - side],
        ),
        so: line.so - (before.get(id) ?? 0),
      };
      const all = totals(l, id, po, line);
      for (const team of [false, true]) {
        const scope = scopeKey(team ? clubId : null, po),
          idx = scope + id;
        const season = team ? (b.current[idx] ??= blank(l.season)) : { ...line, from: l.season };
        const career = team ? (b.career[idx] ??= blank(l.season)) : all;
        if (team) {
          add(season, one);
          add(career, one);
        }
        for (const [span, sum] of [
          ["game", one],
          ["season", season],
          ["career", career],
        ] as const) {
          for (const k of keys[span]) {
            const delta = value(one, k);
            if (!delta) continue;
            const n = value(sum, k);
            const mark = {
              id,
              name: p.name,
              value: n,
              from: sum.from,
              to: l.season,
              ...(span === "game" && { date: game.date }),
              ...((team || span === "game") && { clubId }),
            };
            const key = listKey(scope, span, k);
            if (!pending.has(key)) pending.set(key, b.lists[key]?.[0]);
            place(b, scope, span, k, mark);
            if (pending.get(key)) changes.push({ key, k, span, mark, clubId, team });
            if (!team && !po && span === "career")
              for (const threshold of milestones[k] ?? []) {
                if (n - delta >= threshold || n < threshold) continue;
                const short = l.clubs.find((c) => c.id === clubId)!.short;
                events.push({
                  id: [l.season, game.id, id, k, threshold].join("-"),
                  date: game.date,
                  gameId: game.id,
                  clubId,
                  playerId: id,
                  playoffs: po,
                  scope: "league",
                  kind: "milestone",
                  text: `${p.name} (${short}) reached ${threshold} regular-season ${k === "gp" ? "games" : labels[k].toLowerCase()}.`,
                });
              }
          }
        }
      }
    }
    // Compare the final leaders against the pregame high, never interim scoring order.
    for (const { key, k, span, mark: m, clubId, team } of changes) {
      const old = pending.get(key)!;
      if (k === "gp") continue; // Shared schedule lengths create mass ties. Celebrate appearances at milestones instead.
      if (m.value < b.lists[key][0].value || m.value < old.value) continue;
      if (span === "game" ? m.value < noteworthy[k] : old.to >= l.season) continue;
      const kind = m.value === old.value ? "tied" : "broken";
      const short = l.clubs.find((c) => c.id === clubId)!.short;
      const category =
        span === "game" ? "single-game" : span === "season" ? "single-season" : "career";
      const subject = team ? "franchise" : "league";
      events.push({
        id: [l.season, game.id, m.id, span, k, team ? clubId : "league"].join("-"),
        date: game.date,
        gameId: game.id,
        clubId,
        playerId: m.id,
        playoffs: po,
        scope: team ? "club" : "league",
        kind,
        performance: [m.id, span, k].join("-"),
        text: `${m.name} (${short}) ${kind === "tied" ? "tied" : "broke"} the ${subject} ${po ? "playoff" : "regular-season"} ${category} record for ${labels[k].toLowerCase()} with ${m.value}${kind === "broken" ? " (previously " + old.value + ")" : ""}.`,
      });
    }
    if (!events.length) return;
    b.events.unshift(...events);
    b.events.length = Math.min(b.events.length, 256);
    const mine = headlines(events.filter((e) => e.clubId === l.user));
    if (mine.length) {
      // Reserve a boundary for each record notice, leaving 255 plan-letter IDs
      // between notices. A development review must not change the next record ID
      // or advance the career serial that determines future player and trade IDs.
      const latest = Math.max(l.serial, l.news[0]?.id ?? 0);
      l.news.unshift({
        id: (Math.floor(latest * 256) + 1) / 256,
        date: game.date,
        kind: "Club",
        title: mine.some((e) => e.kind === "milestone") ? "Career milestone" : "In the record book",
        body:
          mine
            .slice(0, 3)
            .map((e) => e.text)
            .join(" ") +
          (mine.length > 3 ? " See History > Records for all " + mine.length + " highlights." : ""),
        playerId: mine[0].playerId,
      });
      l.news.length = Math.min(l.news.length, 250);
    }
  };
}
/** A league and club high for the same performance need only one headline. */
export function headlines(events: RecordEvent[]) {
  const pair = (e: RecordEvent) => [e.performance, e.kind].join("/");
  const clubs = new Set(events.filter((e) => e.performance && e.scope === "club").map(pair));
  const league = new Set(events.filter((e) => e.performance && e.scope === "league").map(pair));
  return events.flatMap((e) => {
    if (!e.performance) return [e];
    if (e.scope === "club") return league.has(pair(e)) ? [] : [e];
    if (!clubs.has(pair(e))) return [e];
    return [
      {
        ...e,
        text: e.text
          .replace("the league ", "the league and franchise ")
          .replace(/record for/, "records for")
          .replace(/ \(previously [0-9]+\)/, ""),
      },
    ];
  });
}
export function recordBook(l: League, clubId: string | null, span: Span, playoffs: boolean) {
  const b = l.recordBook ?? seed(l),
    scope = scopeKey(clubId, playoffs);
  return {
    rows: keys[span].map((key) => ({
      key,
      label: labels[key],
      marks: b.lists[listKey(scope, span, key)] ?? [],
    })),
    coverage: b.partial
      ? `Partial history. Tracking since ${b.start}, plus retained totals. Some season and club splits are unavailable.`
      : "Since career start. Completed games only.",
    events: b.events.filter(
      (e) =>
        e.date <= l.date &&
        e.playoffs === playoffs &&
        (clubId === null
          ? e.scope === "league"
          : e.clubId === clubId &&
            (e.scope === "club" ||
              !e.performance ||
              !b.events.some(
                (other) =>
                  other.scope === "club" &&
                  other.gameId === e.gameId &&
                  other.performance === e.performance,
              ))),
    ),
  };
}
