import { UserRound } from "lucide-react";
import { pageLabel, tabLabel } from "./labels.mts";
import { bands } from "../franchise/scale.mts";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { faceOf, plain } from "../franchise/art.mts";
import { isYou } from "../franchise/coach.mts";
import { portraitOf, staffPortrait, type Sweater } from "../franchise/people.mts";
import type { Club, League, Player, Staff } from "../franchise/types.mts";
import { pictureUrl, useArt } from "./art";
import { coachFace } from "./coaches.mts";
import { DrawnFace } from "./DrawnFace";
import { useFranchise } from "./store";

type Look = {
  short: string;
  field: string;
  trim: string;
  city?: string;
  nickname?: string;
  name?: string;
};
/** A picture from the user's folder, or what the game draws itself when there is none. */
export function Picture({
  file,
  size,
  className,
  children,
  eager = false,
}: {
  file: string | undefined;
  size: number;
  className: string;
  children: ReactNode;
  eager?: boolean;
}) {
  const turn = useArt((s) => s.turn);
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [file, turn]);
  if (!file || broken) return children;
  return (
    <img
      key={eager ? file + turn : undefined}
      className={className}
      src={pictureUrl(file, size, turn)}
      width={size}
      height={size}
      alt=""
      loading={eager ? "eager" : "lazy"}
      onLoad={eager ? (e) => (e.currentTarget.dataset.drawn = "") : undefined}
      onError={() => setBroken(true)}
    />
  );
}
/** The address of a club's logo in the folder, for a canvas */
export function useLogo(name: string, size: number) {
  const { art, turn } = useArt();
  const file = art?.logos.get(plain(name));
  return file && pictureUrl(file, size, turn);
}
export function Crest({ club, size = 28 }: { club: Look; size?: number }) {
  const art = useArt((s) => s.art);
  const name = club.name ?? (club.city ?? "") + (club.nickname ?? "");
  return (
    <Picture
      file={name ? art?.logos.get(plain(name)) : undefined}
      size={size}
      className="fx-crest fx-logo"
    >
      <Drawn club={club} size={size} />
    </Picture>
  );
}
/** The photo from the folder, else a drawn face for someone invented */
export function Face({
  p,
  size,
  l: given,
  game,
  children = null,
  eager = false,
}: {
  p: Player;
  size: number;
  /** Only where it is not the open career */
  l?: League;
  game?: Sweater;
  /** What to show for a real person without a photo */
  children?: ReactNode;
  /** Short highlights share the on-ice thumbnail cache and need the first paint. */
  eager?: boolean;
}) {
  const art = useArt((s) => s.art),
    open = useFranchise((s) => s.league),
    l = given ?? open;
  const drawn = l && portraitOf(l, p, game);
  const fallback = children ?? <MissingFace size={size} />;
  return (
    <Picture file={art ? faceOf(art, p) : undefined} size={size} className="fx-face" eager={eager}>
      {drawn ? (
        <DrawnFace of={drawn} size={eager ? 64 : size} eager={eager}>
          {fallback}
        </DrawnFace>
      ) : (
        fallback
      )}
    </Picture>
  );
}
export function MissingFace({ size }: { size: number }) {
  return (
    <span
      className="fx-face fx-noface"
      aria-hidden="true"
      style={{
        display: "inline-grid",
        placeItems: "center",
        width: size,
        height: size,
        maxWidth: "100%",
        maxHeight: "100%",
      }}
    >
      <UserRound size={size * 0.62} />
    </span>
  );
}
/** Whether there is a photo or a drawn face */
export function useHasFace(l: League, p: Player) {
  const art = useArt((s) => s.art);
  return (!!art && !!faceOf(art, p)) || !!portraitOf(l, p);
}
/** The user as they made themselves, a photo of a real head coach or former player, or a drawn face */
export function StaffFace({
  s,
  p,
  size = 24,
  l: given,
}: {
  s: Staff;
  p?: Player;
  size?: number;
  l?: League;
}) {
  const { art, coaches } = useArt(),
    open = useFranchise((x) => x.league),
    l = given ?? open;
  const drawn = l && staffPortrait(l, s);
  const file = isYou(s)
    ? undefined
    : p
      ? art && faceOf(art, p)
      : drawn
        ? undefined
        : coachFace(coaches, s);
  return (
    <Picture file={file || undefined} size={size} className="fx-face">
      {drawn ? (
        <DrawnFace of={drawn} size={size}>
          <MissingFace size={size} />
        </DrawnFace>
      ) : (
        <MissingFace size={size} />
      )}
    </Picture>
  );
}
export function Flag({
  nation,
  size = 22,
  children = null,
}: {
  nation: string;
  size?: number;
  children?: ReactNode;
}) {
  const art = useArt((s) => s.art);
  return (
    <Picture file={art?.flags.get(nation)} size={size} className="fx-flag">
      {children}
    </Picture>
  );
}
/** Original clubs have no logo artwork, so the crest is drawn from their colours and letters. */
function Drawn({ club, size }: { club: Look; size: number }) {
  const id = useId();
  return (
    <svg className="fx-crest" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <clipPath id={id}>
        <path d="M4 5h32v17c0 8-8 13-16 16C12 35 4 30 4 22Z" />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <rect width="40" height="40" fill={club.field} />
        <path d="M-2 33 30 -6h9L4 42Z" fill={club.trim} opacity=".3" />
      </g>
      <path
        d="M4 5h32v17c0 8-8 13-16 16C12 35 4 30 4 22Z"
        fill="none"
        stroke={club.trim}
        strokeWidth="2.4"
      />
      <text
        x="20"
        y="22.5"
        textAnchor="middle"
        fill="#fff"
        fontSize="13"
        fontWeight="800"
        fontFamily="var(--bl-display)"
      >
        {club.short}
      </text>
    </svg>
  );
}
export function ClubTag({ club, full }: { club: Club; full?: boolean }) {
  return (
    <span className="fx-club">
      <Crest club={club} size={22} />
      {full ? `${club.city} ${club.nickname}`.trim() : club.short}
    </span>
  );
}
/** Tabs with arrow-key movement, as the pattern expects. */
export function Tabs<T extends string>({
  list,
  value,
  onChange,
  label,
  names,
}: {
  list: readonly T[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  names?: Partial<Record<T, ReactNode>>;
}) {
  const box = useRef<HTMLDivElement>(null);
  function key(e: KeyboardEvent) {
    const move = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!move) return;
    e.preventDefault();
    e.stopPropagation();
    const i = (list.indexOf(value) + move + list.length) % list.length;
    onChange(list[i]);
    box.current?.querySelectorAll<HTMLButtonElement>("button")[i]?.focus();
  }
  return (
    <div
      className="fx-tabs"
      role="tablist"
      data-tabs={label}
      aria-label={pageLabel(label)}
      ref={box}
      onKeyDown={key}
    >
      {list.map((t) => (
        <button
          key={t}
          role="tab"
          title={label === "Contracts" && t === "Restricted" ? "Restricted free agents" : undefined}
          aria-selected={t === value}
          tabIndex={t === value ? 0 : -1}
          onClick={() => onChange(t)}
        >
          {names?.[t] ?? tabLabel(label, t)}
        </button>
      ))}
    </div>
  );
}
export function Pick<T extends string>({
  label,
  value,
  list,
  onChange,
  names,
  hide,
}: {
  label: string;
  value: T;
  list: readonly T[];
  onChange: (v: T) => void;
  names?: Partial<Record<T, string>>;
  hide?: boolean;
}) {
  return (
    <label className="fx-pick">
      <span className={hide ? "sr-only" : undefined}>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {list.map((v) => (
          <option key={v} value={v}>
            {names?.[v] ?? v}
          </option>
        ))}
      </select>
    </label>
  );
}
export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="fx-empty">{children}</p>
);
/** Two clubs' numbers either side of a label, with a bar in their colours. */
export function Versus({
  label,
  a,
  b,
  colors,
  show = String,
}: {
  label: string;
  a: number | null;
  b: number | null;
  colors: [string, string];
  show?: (v: number) => string;
}) {
  const total = (a ?? 0) + (b ?? 0);
  return (
    <div className="fx-versus">
      <b>{a === null ? "—" : show(a)}</b>
      <span>{label}</span>
      <b>{b === null ? "—" : show(b)}</b>
      <i aria-hidden="true" style={{ background: colors[1] }}>
        <i
          style={{ width: (total ? (100 * (a ?? 0)) / total : 50) + "%", background: colors[0] }}
        />
      </i>
    </div>
  );
}
export function Energy({ value }: { value: number | undefined }) {
  if (value === undefined) return null;
  return (
    <i
      className="fx-energy"
      role="img"
      aria-label={`Energy ${Math.round(value)}`}
      title={`Energy ${Math.round(value)}`}
      data-low={value < 40 || undefined}
    >
      <i style={{ width: value + "%" }} />
    </i>
  );
}
/** Colour bands for ratings, the same thresholds everywhere. */
export const Rating = ({ v }: { v: number }) => (
  <b className="fx-rating" data-band={bands.filter((b) => v >= b).length}>
    {v}
  </b>
);
/** A short list of reasons, each with what it adds. Good ones are green and bad ones are red. */
export const Points = ({ rows }: { rows: [label: string, good: number, text: string][] }) =>
  rows.length ? (
    <ul className="fx-points">
      {rows.map(([label, good, text]) => (
        <li key={label}>
          <span>{label}</span>
          <b data-good={good > 0}>{text}</b>
        </li>
      ))}
    </ul>
  ) : null;
