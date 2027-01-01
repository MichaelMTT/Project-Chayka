import { isTryout } from "./affiliate.mts";
import { clubName } from "./core.mts";
import type { League } from "./types.mts";

type Target = { kind: "player" | "club"; id: string };
export type SocialReference = { name: string; target: Target };
export type SocialMention = SocialReference & { start: number };

export function playerReference(p: { id: string; name: string }): SocialReference {
  return { name: p.name, target: { kind: "player", id: p.id } };
}

export function clubReference(id: string, name: string): SocialReference {
  return { name, target: { kind: "club", id } };
}

/** Keep the order supplied by the source when the same name represents different people. */
export function locateMentions(text: string, references: SocialReference[]): SocialMention[] {
  let end = 0;
  const mentions: SocialMention[] = [];
  for (const ref of references) {
    let start = text.indexOf(ref.name, end);
    while (
      start >= 0 &&
      (word.test(text[start - 1] ?? "") || word.test(text[start + ref.name.length] ?? ""))
    )
      start = text.indexOf(ref.name, start + 1);
    if (start < 0 || !ref.name) continue;
    mentions.push({ ...ref, start });
    end = start + ref.name.length;
  }
  return mentions;
}

type Mention = { name: string; target: Target | null };
const words = /[\p{L}\p{M}\p{N}]+/gu;
const word = /[\p{L}\p{M}\p{N}]/u;

/** Match whole names, including those omitted from the post's primary player or club metadata. */
export function socialMentions(l: League) {
  const names = new Map<string, Map<string, Mention>>();
  function add(name: string, target: Target | null) {
    const first = name.match(words)?.[0];
    if (!first) return;
    const bucket = names.get(first) ?? new Map<string, Mention>();
    const previous = bucket.get(name);
    if (previous && (previous.target?.id !== target?.id || previous.target?.kind !== target?.kind))
      target = null;
    bucket.set(name, { name, target });
    names.set(first, bucket);
  }
  for (const p of Object.values(l.players))
    add(p.name, p.status === "pool" || isTryout(p.id) ? null : { kind: "player", id: p.id });
  for (const s of l.staff) {
    const former = s.playerId && l.players[s.playerId];
    const club = l.clubs.find((c) => c.id === s.clubId);
    add(
      s.name,
      former && former.status !== "pool"
        ? { kind: "player", id: former.id }
        : club && s.role === "Head coach"
          ? { kind: "club", id: club.id }
          : null,
    );
  }
  for (const c of l.clubs) add(clubName(c), { kind: "club", id: c.id });
  const navigable = (target: Target, postId?: string) => {
    if (target.kind === "club") return l.clubs.some((c) => c.id === target.id);
    const player = Object.hasOwn(l.players, target.id) ? l.players[target.id] : undefined;
    const story = l.prospectSpotlight;
    const featured =
      story &&
      story.playerId === target.id &&
      story.asOf <= l.date &&
      postId === "prospect-watch-" + story.draftYear + "-" + story.playerId;
    return player && (player.status !== "pool" || featured) && !isTryout(player.id);
  };
  return (
    text: string,
    clubs: string[] = [],
    explicit: SocialMention[] = [],
    postId?: string,
  ): { text: string; target?: Target }[] => {
    const aliases = new Map<string, Mention[]>();
    for (const c of l.clubs) {
      if (!clubs.includes(c.id)) continue;
      for (const name of new Set([c.short, c.nickname, c.city])) {
        const first = name?.match(words)?.[0];
        if (!first) continue;
        const bucket = aliases.get(first) ?? [];
        bucket.push({ name, target: { kind: "club", id: c.id } });
        aliases.set(first, bucket);
      }
    }
    const parts: { text: string; target?: Target }[] = [];
    let offset = 0;
    const tokens = new Map([...text.matchAll(words)].map((match) => [match.index, match[0]]));
    const starts = [...new Set([...tokens.keys(), ...explicit.map((m) => m.start)])].sort(
      (a, b) => a - b,
    );
    for (const start of starts) {
      if (start < offset) continue;
      const next = explicit.find((m) => m.start >= start);
      if (next?.start === start) {
        if (start > offset) parts.push({ text: text.slice(offset, start) });
        parts.push({
          text: next.name,
          target: navigable(next.target, postId) ? next.target : undefined,
        });
        offset = start + next.name.length;
        continue;
      }
      const token = tokens.get(start)!;
      const candidates = [...(names.get(token)?.values() ?? []), ...(aliases.get(token) ?? [])]
        .filter(
          ({ name }) =>
            text.startsWith(name, start) &&
            !word.test(text[start + name.length] ?? "") &&
            (!next || start + name.length <= next.start),
        )
        .sort((a, b) => b.name.length - a.name.length);
      const first = candidates[0];
      if (!first) continue;
      const target = first.target;
      const unique =
        target &&
        candidates.every(
          (c) =>
            c.name !== first.name || (c.target?.id === target.id && c.target.kind === target.kind),
        );
      if (start > offset) parts.push({ text: text.slice(offset, start) });
      parts.push({ text: first.name, target: unique ? target : undefined });
      offset = start + first.name.length;
    }
    if (offset < text.length) parts.push({ text: text.slice(offset) });
    return parts;
  };
}
