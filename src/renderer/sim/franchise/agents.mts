import { addDays, clamp, daysBetween } from "./core.mts";
import { trait } from "./form.mts";
import { person } from "./names.mts";
import { letDown } from "./promises.mts";
import type { AgentNote, League, Player } from "./types.mts";
import { agentOf, type AgentStyle } from "./wants.mts";

/**
 * The agents behind the players. Who represents whom follows from the player and the seed and is not
 * saved. The career keeps what the user's club did to their clients, and an agent's view of the club
 * follows from that. All agents are invented, and all sizes are our own design.
 */
export type Agent = { id: string; name: string; style: AgentStyle };
/** Agents of each style, about in line with how many players have it */
const counts: Record<AgentStyle, number> = {
  Straightforward: 14,
  "Hard bargainer": 8,
  Impatient: 8,
  Patient: 10,
};
const lists = new Map<number, Record<AgentStyle, Agent[]>>();
/** The agents of a career by style. They depend on the seed alone. */
function byStyle(seed: number) {
  const known = lists.get(seed);
  if (known) return known;
  const taken = new Set<string>();
  const out = {} as Record<AgentStyle, Agent[]>;
  for (const style of Object.keys(counts) as AgentStyle[])
    out[style] = Array.from({ length: counts[style] }, (_, i) => {
      const id = `${style} ${i}`;
      let n = 0,
        name = "";
      do name = person(() => trait(`${seed} ${id}`, ++n)).name;
      while (taken.has(name) && n < 300);
      taken.add(name);
      return { id, name, style };
    });
  lists.set(seed, out);
  return out;
}
export const agentsOf = (l: League) => Object.values(byStyle(l.config.seed)).flat();
export function agentFor(l: League, p: Pick<Player, "id">): Agent {
  const list = byStyle(l.config.seed)[agentOf(p as Player)];
  return list[Math.floor(trait(p.id, 120) * list.length)];
}

/** Days until an agent has forgotten something */
export const REMEMBERS = 730;
/** Talks with one player within this many days count as the same ones */
const SAME = 60;
/** What each thing does to an agent's view, which runs from -100 to 100 */
export const marks = { kept: 20, deal: 8, insult: -10, failed: -15, broken: -40 } as const;
export type NoteKind = keyof typeof marks;
/** Good deals alone do not make friends for life. */
const DEALS = 24;
/** Offers it may take to sign without a fight */
const SMOOTH = 3;

const noteText: Record<NoteKind, (name: string) => string> = {
  kept: (name) => `You kept your promise to ${name}`,
  deal: (name) => `${name} signed without a fight`,
  insult: (name) => `You made ${name} an insulting offer`,
  failed: (name) => `Negotiations over ${name} failed`,
  broken: (name) => `You broke a promise to ${name}`,
};
/** What is left of something that happened on a day, from 1 to 0 */
const left = (l: League, date: string) => clamp(1 - daysBetween(date, l.date) / REMEMBERS, 0, 1);

export type View = {
  /** -100 to 100, 0 for an agent who has no opinion */
  score: number;
  word: "Very good" | "Good" | "Neutral" | "Poor" | "Very poor";
  /** Newest first */
  why: { label: string; date: string; by: number }[];
};
/** What an agent thinks of the user's club, and why */
export function viewOf(
  l: League,
  agent: Agent,
  counts: (n: AgentNote) => boolean = () => true,
): View {
  const notes = (l.agents ?? []).filter(
    (n) => n.clubId === l.user && agentFor(l, { id: n.playerId }).id === agent.id && counts(n),
  );
  const why = notes
    .map((n) => ({
      label: noteText[n.kind](l.players[n.playerId]?.name ?? n.name),
      date: n.date,
      by: Math.round(marks[n.kind] * left(l, n.date)),
      kind: n.kind,
    }))
    .filter((w) => w.by)
    .reverse();
  const sum = (deals: boolean) =>
    why.filter((w) => (w.kind === "deal") === deals).reduce((n, w) => n + w.by, 0);
  const score = clamp(sum(false) + Math.min(DEALS, sum(true)), -100, 100);
  return {
    score,
    word:
      score >= 40
        ? "Very good"
        : score >= 8
          ? "Good"
          : score > -8
            ? "Neutral"
            : score > -40
              ? "Poor"
              : "Very poor",
    why: why.map(({ label, date, by }) => ({ label, date, by })),
  };
}

/** What an agent's view does to negotiations: a share of the price, and offers more or fewer */
export const sway = {
  "Very good": { by: -0.03, rounds: 1 },
  Good: { by: -0.02, rounds: 1 },
  Neutral: { by: 0, rounds: 0 },
  Poor: { by: 0.02, rounds: -1 },
  "Very poor": { by: 0.03, rounds: -1 },
} as const satisfies Record<View["word"], { by: number; rounds: number }>;
/**
 * How the agent's view changes negotiations over one player, and the reason that weighs most. Nothing
 * counts twice: a promise broken to this player and offers that were too low already raise the price.
 */
export function swayOn(l: League, p: Player) {
  const angry = !!p.letDown && letDown(l, p, l.user),
    heated = !!l.talks[p.id]?.heat;
  const view = viewOf(
    l,
    agentFor(l, p),
    (n) =>
      n.playerId !== p.id ||
      (n.kind === "broken" ? !angry : n.kind === "insult" || n.kind === "failed" ? !heated : true),
  );
  const { by, rounds } = sway[view.word];
  // Newest first, so of two that weigh the same the newer one is named.
  const why = view.why
    .filter((w) => w.by * view.score > 0)
    .reduce<View["why"][number] | undefined>(
      (a, b) => (a && Math.abs(a.by) >= Math.abs(b.by) ? a : b),
      undefined,
    );
  return { word: view.word, by, rounds, ...(by && why && { why }) };
}

/** Remembers what the user's club did to a player. Talks with one player leave one mark, the worst. */
export function note(l: League, p: Player, kind: NoteKind) {
  // Offers (including unsigned free agents) and promise decisions come from the controlled club.
  const clubId = l.user;
  if (!l.clubs.some((c) => c.id === clubId)) throw Error("The negotiating club is missing.");
  const all = (l.agents ?? []).filter((n) => addDays(n.date, REMEMBERS) > l.date);
  const talks = (n: AgentNote) =>
    n.clubId === clubId &&
    n.playerId === p.id &&
    (n.kind === "insult" || n.kind === "failed") &&
    daysBetween(n.date, l.date) < SAME;
  const add = () => all.push({ clubId, date: l.date, kind, playerId: p.id, name: p.name });
  if (kind === "insult" || kind === "failed") {
    const before = all.find(talks);
    if (!before) add();
    else if (kind === "failed" && before.kind === "insult") {
      all.splice(all.indexOf(before), 1);
      add();
    }
  } else if (kind !== "deal" || !all.some(talks)) add();
  if (all.length) l.agents = all;
  else delete l.agents;
}
/** After an offer by the user: how it went. An entry-level contract is no achievement. */
export function noteTalks(
  l: League,
  p: Player,
  r: { accept: boolean; ended: boolean; insult: boolean; talk: { rounds: number } },
  entry: boolean,
) {
  if (r.ended) note(l, p, "failed");
  else if (r.insult) note(l, p, "insult");
  else if (r.accept && !entry && r.talk.rounds <= SMOOTH) note(l, p, "deal");
}

/** For checkLeague: whether what the agents remember is sound */
export const validNotes = (v: unknown, today: string, clubs: ReadonlySet<string>): boolean =>
  Array.isArray(v) &&
  v.every(
    (n) =>
      !!n &&
      typeof n === "object" &&
      (n.clubId === undefined || (typeof n.clubId === "string" && clubs.has(n.clubId))) &&
      typeof n.date === "string" &&
      /^\d{4}-\d\d-\d\d$/.test(n.date) &&
      n.date <= today &&
      typeof n.playerId === "string" &&
      typeof n.name === "string" &&
      Object.hasOwn(marks, String(n.kind)),
  );
