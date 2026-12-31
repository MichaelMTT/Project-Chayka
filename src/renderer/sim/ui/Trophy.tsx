import { useId, type ReactNode } from "react";
import { clubName, clubOf, seasonLabel } from "../franchise/core.mts";
import { engravings, stamped, type Engraving } from "../franchise/engraving.mts";
import type { Trophy } from "../franchise/trophies.mts";
import type { League } from "../franchise/types.mts";

const MIDDLE = 200;
/** How far a ring of this half width bows toward the viewer */
const bow = (w: number) => w * 0.1;
/** The front edge of a ring, left to right. `part` leaves out the ends. */
const edge = (y: number, w: number, part = 1) => {
  const s = bow(w),
    end = y + s * (1 - part * part);
  return `M${MIDDLE - w * part} ${end}Q${MIDDLE} ${y + s * (1 + part * part)} ${MIDDLE + w * part} ${end}`;
};
/** A ring between two heights, with its own half width at each */
const ring = (y: number, w: number, y2: number, w2 = w) =>
  `${edge(y, w)}L${MIDDLE + w2} ${y2}Q${MIDDLE} ${y2 + 2 * bow(w2)} ${MIDDLE - w2} ${y2}Z`;
const rows = <T,>(list: T[], n: number) =>
  Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

/**
 * A close look at a trophy, for the back of a banner. Every winner of the career is engraved on it: the
 * year, the club and, on the championship trophy, the players.
 */
export function TrophyArt({
  l,
  trophy,
  pending,
  view = "0 0 400 300",
}: {
  l: League;
  trophy: Trophy;
  /** The winners of a game that is not recorded yet */
  pending?: { club: string; names: string[] };
  /** The part to show, as an SVG view box */
  view?: string;
}) {
  const id = useId().replace(/\W/g, "");
  const list = engravings(l, trophy, pending);
  const name = (e: Engraving) => clubName(clubOf(l, e.club));
  const newest = list.at(-1);
  const url = (s: string) => `url(#${id}${s})`;
  let lines = 0;
  /** Letters cut into the metal: a dark cut with light on its lower lip */
  const cut = (d: string, size: number, text: string, strong = false) => {
    const key = `${id}t${lines++}`;
    return (
      <g key={key} fontSize={size} fontWeight={strong ? 800 : 600} textAnchor="middle">
        <path id={key} d={d} fill="none" />
        {[
          ["#fff", 0.42, 0.7],
          ["#05080b", -0.22, 0.5],
          ["#28313a", 0, strong ? 0.95 : 0.86],
        ].map(([fill, dy, opacity]) => (
          <text key={fill} fill={fill as string} opacity={opacity} dy={dy}>
            <textPath href={`#${key}`} startOffset="50%">
              {text}
            </textPath>
          </text>
        ))}
      </g>
    );
  };
  /** One piece of metal: its color, its own light from above, and the brushing */
  const metal = (d: string, key: string) => (
    <g key={key}>
      <path d={d} fill={url("m")} />
      <path d={d} fill={url("v")} />
      <path d={d} fill="#fff" filter={url("b")} opacity=".34" style={{ mixBlendMode: "overlay" }} />
    </g>
  );
  /** A raised bead between two rings */
  const bead = (y: number, w: number, size = 5) => (
    <g key={`b${y}`} fill="none" strokeLinecap="round">
      <path d={edge(y + size * 0.55, w + 1)} stroke="#0c1116" strokeWidth={size} opacity=".6" />
      <path d={edge(y, w + 2)} stroke={url("m")} strokeWidth={size} />
      <path
        d={edge(y - size * 0.22, w + 1, 0.97)}
        stroke="#fff"
        strokeWidth={size * 0.2}
        opacity=".75"
      />
    </g>
  );
  let art: ReactNode;
  if (trophy.kind === "cup") {
    // The two newest champions have a band each, and those before them a collar.
    const bands = list.slice(-2),
      before = list.slice(0, -2).slice(-3);
    const collars = [
      [-8, 80],
      [15, 87],
      [38, 95],
    ];
    const top = 112,
      deep = 78,
      wide = 170;
    art = (
      <>
        {collars.map(([y, w], i) => {
          const e = before[i - (3 - before.length)];
          return (
            <g key={y}>
              {metal(ring(y, w, y + 23, w + 3), "c")}
              {bead(y, w, 3.4)}
              {e &&
                cut(edge(y + 14, w, 0.9), 6.6, `${seasonLabel(e.year)} ${name(e).toUpperCase()}`)}
            </g>
          );
        })}
        {metal(
          `${edge(61, 100)}C${MIDDLE + 106} 84 ${MIDDLE + 166} 84 ${MIDDLE + wide} ${top}Q${MIDDLE} ${top + 2 * bow(wide)} ${MIDDLE - wide} ${top}C${MIDDLE - 166} 84 ${MIDDLE - 106} 84 ${MIDDLE - 100} 61Z`,
          "s",
        )}
        {bead(61, 100, 6)}
        {[0, 1, 2].map((i) => {
          const y = top + i * deep,
            e = bands[i];
          return (
            <g key={i}>
              {metal(ring(y, wide, y + deep), "r")}
              {bead(y, wide)}
              {e && (
                <>
                  {cut(
                    edge(y + 17, wide, 0.9),
                    11.5,
                    `${seasonLabel(e.year)}  ${name(e).toUpperCase()}`,
                    true,
                  )}
                  {rows(e.names.map(stamped), 5).map((r, n) =>
                    cut(edge(y + 28.5 + n * 9.6, wide, 0.94), 7.4, r.join("   ")),
                  )}
                </>
              )}
            </g>
          );
        })}
      </>
    );
  } else {
    const plates = list.slice(-9),
      handles = trophy.kind === "east";
    const bowl = handles ? 128 : 158;
    art = (
      <>
        {handles &&
          [-1, 1].map((side) => {
            const at = (x: number) => MIDDLE + side * x;
            const d = `M${at(118)} 4C${at(196)} -22 ${at(204)} 62 ${at(84)} 60`;
            return (
              <g key={side} fill="none" strokeLinecap="round">
                <path d={d} stroke="#0c1116" strokeWidth="14" opacity=".45" />
                <path d={d} stroke="#aeb8c1" strokeWidth="11" />
                <path d={d} stroke="#fff" strokeWidth="2.4" opacity=".8" />
              </g>
            );
          })}
        {metal(
          `M${MIDDLE - bowl} -20H${MIDDLE + bowl}C${MIDDLE + bowl - 8} 52 ${MIDDLE + 60} 82 ${MIDDLE + 24} 90Q${MIDDLE} 95 ${MIDDLE - 24} 90C${MIDDLE - 60} 82 ${MIDDLE - bowl + 8} 52 ${MIDDLE - bowl} -20Z`,
          "w",
        )}
        {handles
          ? [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5].map((n) => {
              const d = `M${MIDDLE + n * 4} 90C${MIDDLE + n * 9} 76 ${MIDDLE + n * 20} 60 ${MIDDLE + n * 22} 30`;
              return (
                <g key={n} fill="none">
                  <path d={d} stroke="#0c1116" strokeWidth="2" opacity=".45" />
                  <path
                    d={d}
                    stroke="#fff"
                    strokeWidth=".9"
                    opacity=".6"
                    transform="translate(1.6)"
                  />
                </g>
              );
            })
          : [bead(14, 150, 4), bead(38, 134, 4)]}
        {metal(ring(90, 24, 104, 20), "n")}
        {bead(96, 27, 8)}
        {metal(
          `${edge(104, 20)}C${MIDDLE + 30} 122 ${MIDDLE + 92} 120 ${MIDDLE + 104} 134Q${MIDDLE} 154 ${MIDDLE - 104} 134C${MIDDLE - 92} 120 ${MIDDLE - 30} 122 ${MIDDLE - 20} 104Z`,
          "f",
        )}
        <path d={ring(134, 122, 148, 132)} fill="#1a2027" />
        <path d={ring(148, 146, 320, 150)} fill="#141a20" />
        <path d={ring(148, 146, 320, 150)} fill={url("w")} />
        {bead(148, 146, 4)}
        {[0, 1, 2].map((r) =>
          [0, 1, 2].map((c) => {
            const e = plates[r * 3 + c],
              x = MIDDLE + (c - 1) * 92,
              y = 168 + r * 44 + (c === 1 ? 13 : 8);
            const tilt = (1 - c) * 4;
            return (
              <g key={`${r}${c}`} transform={`rotate(${tilt} ${x} ${y + 16})`}>
                <rect x={x - 41} y={y} width="82" height="32" rx="2" fill={url("m")} />
                <rect x={x - 41} y={y} width="82" height="32" rx="2" fill={url("v")} />
                <rect
                  x={x - 40.5}
                  y={y + 0.5}
                  width="81"
                  height="31"
                  rx="2"
                  fill="none"
                  stroke="#fff"
                  strokeOpacity=".6"
                />
                {e && (
                  <>
                    {cut(`M${x - 40} ${y + 13}H${x + 40}`, 9.5, seasonLabel(e.year), true)}
                    {cut(
                      `M${x - 60} ${y + 25}H${x + 60}`,
                      7,
                      (clubOf(l, e.club).nickname || clubOf(l, e.club).city).toUpperCase(),
                    )}
                  </>
                )}
              </g>
            );
          }),
        )}
      </>
    );
  }
  return (
    <svg
      className="fx-trophy"
      data-kind={trophy.kind}
      viewBox={view}
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={
        `Trophy of the ${trophy.name}` +
        (newest
          ? `. Last engraved: ${seasonLabel(newest.year)} ${name(newest)}${newest.names.length ? `, ${newest.names.join(", ")}` : ""}`
          : "")
      }
    >
      <defs>
        {/* Polished silver: dark at the turn of the edge, with two windows reflected in it */}
        <linearGradient id={id + "m"}>
          {[
            [0, "#1d242b"],
            [0.05, "#5b6670"],
            [0.13, "#aab4bd"],
            [0.2, "#f7fafc"],
            [0.26, "#cdd5dc"],
            [0.36, "#8a959f"],
            [0.5, "#a9b3bc"],
            [0.64, "#c3ccd4"],
            [0.74, "#8d98a2"],
            [0.82, "#e9eef2"],
            [0.88, "#9aa5af"],
            [0.95, "#4d5761"],
            [1, "#171d23"],
          ].map(([at, color]) => (
            <stop key={at} offset={at} stopColor={color as string} />
          ))}
        </linearGradient>
        <linearGradient id={id + "v"} x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".34" />
          <stop offset=".22" stopColor="#fff" stopOpacity="0" />
          <stop offset=".72" stopColor="#0c1116" stopOpacity="0" />
          <stop offset="1" stopColor="#0c1116" stopOpacity=".5" />
        </linearGradient>
        <linearGradient id={id + "w"}>
          <stop offset="0" stopColor="#000" stopOpacity=".7" />
          <stop offset=".22" stopColor="#fff" stopOpacity=".16" />
          <stop offset=".5" stopColor="#fff" stopOpacity=".03" />
          <stop offset=".84" stopColor="#fff" stopOpacity=".1" />
          <stop offset="1" stopColor="#000" stopOpacity=".7" />
        </linearGradient>
        <filter id={id + "b"} x="0" y="0" width="1" height="1">
          <feTurbulence type="fractalNoise" baseFrequency=".008 .75" numOctaves="2" seed="7" />
          <feColorMatrix type="saturate" values="0" />
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
      </defs>
      {art}
    </svg>
  );
}
/** One star for the first star of a game, two for the second and three for the third */
export const Stars = ({ n }: { n: number }) => (
  <span
    className="fx-gamestars"
    role="img"
    aria-label={["First", "Second", "Third"][n - 1] + " star"}
  >
    {Array.from({ length: n }, (_, i) => (
      <svg key={i} viewBox="0 0 24 24">
        <path d="M12 1l3.2 7.2 7.8.8-5.9 5.2 1.7 7.7L12 17.9l-6.8 4 1.7-7.7L1 9l7.8-.8z" />
      </svg>
    ))}
  </span>
);
