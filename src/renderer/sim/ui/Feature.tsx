import type { CSSProperties, ReactNode } from "react";
import { clubOf } from "../franchise/core.mts";
import type { League, Player } from "../franchise/types.mts";
import { Portrait } from "./PlayerCard";
import { Crest } from "./parts";

/** One player with the stage to themselves: the photo, the club's light and the words over it */
export function Feature({
  l,
  p,
  clubId = p.clubId,
  label,
  title,
  children,
  className = "",
}: {
  l: League;
  p: Player;
  /** Whose light falls on the player. Null for nobody's. */
  clubId?: string | null;
  label: string;
  title: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const club = clubId ? clubOf(l, clubId) : null;
  return (
    <section
      className={`fx-feature ${className}`}
      aria-label={label}
      style={{ "--spot": club?.field ?? "#2c4a68" } as CSSProperties}
    >
      {club && <Crest club={club} size={420} />}
      <div className="fx-feature-photo" key={p.id}>
        <Portrait l={l} p={p} size={360} />
      </div>
      <div className="fx-feature-words">
        <h2>{title}</h2>
        {children}
      </div>
    </section>
  );
}
/** Numbers under a name, large, with what they are below them */
export const Figures = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="fx-figures">
    {rows.map(([k, v]) => (
      <div key={k}>
        <dd>{v}</dd>
        <dt>{k}</dt>
      </div>
    ))}
  </dl>
);
