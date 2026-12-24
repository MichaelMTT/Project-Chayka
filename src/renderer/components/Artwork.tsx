import { useEffect, useRef, useState } from "react";
import {
  cachedCrest,
  cachedPortrait,
  loadCrest,
  loadPortrait,
  useMediaRevision,
} from "../state/mediaCache";
import type { League, Player } from "../types";

export function Avatar({ p, large = false }: { p: Player; large?: boolean }) {
  const rev = useMediaRevision((s) => s.rev);
  const [loaded, set] = useState<{ player: Player; rev: number; url: string | null }>();
  const known = cachedPortrait(p);
  const src = known !== undefined ? known : loaded?.player === p && loaded.rev === rev ? loaded.url : null;
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (cachedPortrait(p) !== undefined) return;
    let valid = true;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      loadPortrait(p)
        .then((url) => {
          if (valid) set({ player: p, rev, url });
        })
        .catch(() => {});
    });
    observer.observe(ref.current!);
    return () => {
      valid = false;
      observer.disconnect();
    };
  }, [p, rev]);
  return (
    <span
      aria-hidden
      ref={ref}
      className={"avatar" + (large ? " heroPhoto" : "")}
    >
      {src ? (
        <img alt="" src={src} />
      ) : (
        p.name
          .split(/\s+/)
          .map((x) => x[0])
          .join("")
          .slice(0, 2)
      )}
    </span>
  );
}

export function Crest({
  d,
  team,
  art,
}: {
  d: League;
  team: number;
  art?: number;
}) {
  const rev = useMediaRevision((s) => s.rev);
  const id = art ?? d.artwork?.[team];
  const [loaded, set] = useState<{ id: number; url: string | null }>();
  const src = cachedCrest(id) ?? (loaded && loaded.id === id ? loaded.url : null);
  useEffect(() => {
    let alive = true;
    if (id !== undefined && cachedCrest(id) === undefined)
      loadCrest(id)
        .then((url) => {
          if (alive) set({ id, url });
        })
        .catch(() => {});
    return () => {
      alive = false;
    };
  }, [id, rev]);
  return src ? <img className="crest" alt="" src={src} /> : null;
}

export function SlotCrest({ art }: { art: number }) {
  const [src, set] = useState<string | null>(null);
  useEffect(() => {
    loadCrest(art).then(set).catch(() => {});
  }, [art]);
  return src ? <img className="crest" alt="" src={src} /> : null;
}
