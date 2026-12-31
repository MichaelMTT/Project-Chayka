import { isTryout } from "./affiliate.mts";
import { clubName } from "./core.mts";
import type { League } from "./types.mts";

type Target = { kind: "player" | "club"; id: string };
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
  return (text: string, clubs: string[] = []): { text: string; target?: Target }[] => {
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
    for (const match of text.matchAll(words)) {
      const start = match.index;
      if (start < offset) continue;
      const candidates = [
        ...(names.get(match[0])?.values() ?? []),
        ...(aliases.get(match[0]) ?? []),
      ]
        .filter(
          ({ name }) => text.startsWith(name, start) && !word.test(text[start + name.length] ?? ""),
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
