import type { CSSProperties, ReactNode } from "react";
import { abilities, tierNames } from "../franchise/abilities.mts";
import { sizeOf, sizeText } from "../franchise/size.mts";
import {
  ageOf,
  clubName,
  clubOf,
  healthy,
  hit,
  money,
  overall,
  roster,
  shortDate,
} from "../franchise/core.mts";
import { faceOf } from "../franchise/art.mts";
import { projections } from "../franchise/projections.mts";
import { payroll } from "../franchise/market.mts";
import { moodText, moraleOf } from "../franchise/morale.mts";
import { placeOf, seasonOf } from "../franchise/preview.mts";
import { gaa, num, points, recordText, savePct, standings, threes } from "../franchise/records.mts";
import { isRestricted } from "../franchise/restricted.mts";
import { bands } from "../franchise/scale.mts";
import { report } from "../franchise/scouting.mts";
import { teamOf, worldLines } from "../franchise/world.mts";
import { backText } from "../franchise/medical.mts";
import type { League, Player } from "../franchise/types.mts";
import { useArt } from "./art";
import { Jersey } from "./Jersey";
import { Crest, Empty, Face, Flag, Rating } from "./parts";
import { corners, skillNames, skillsOf } from "./skills";
import { openClub, openPlayer, openTeam } from "./store";

const nth = (n: number) =>
  n + (n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th"));
const band = (v: number) => bands.filter((b) => v >= b).length;
const range = ([a, b]: [number, number]) => (a === b ? String(a) : `${a}–${b}`);

/** Where a player is, in a few words. Empty when they play for their club. */
export const placeText = (l: League, p: Player) =>
  ({
    club: "",
    minors: "Affiliate",
    rights: isRestricted(l, p) ? "Restricted free agent" : "Unsigned pick",
    free: "Free agent",
    pool: `${l.season + 1} draft prospect`,
    retired: "Retired",
  })[p.status];
/** The photo, or the player's sweater when the folder has none */
export function Portrait({ l, p, size }: { l: League; p: Player; size: number }) {
  const art = useArt((s) => s.art);
  const club = p.clubId ? clubOf(l, p.clubId) : null;
  if (art && faceOf(art, p)) return <Face p={p} size={size} />;
  return (
    <Jersey
      name={p.name}
      number={p.number}
      field={club?.field ?? "#3a3a40"}
      trim={club?.trim ?? "#a8a8b0"}
    />
  );
}
/** Overall and potential as the user may know them. A prospect only has what the scouts think. */
export function known(l: League, p: Player) {
  const seen = p.status === "pool" ? report(l, p) : null;
  const view = seen ?? projections(l)(p);
  const peak = "range" in view ? view.range : view.ceiling;
  return {
    seen,
    now: seen ? range(seen.now) : String(overall(p)),
    ceiling: range(peak),
    peak,
    confidence: view.confidence,
  };
}
export function Radar({ p }: { p: Player }) {
  const at = (i: number, r: number) => [
    180 + Math.sin((i * Math.PI) / 3) * r,
    143 - Math.cos((i * Math.PI) / 3) * r,
  ];
  // The middle is 30, because nobody in the league is near nothing.
  const reach = (v: number) => (101 * Math.max(0, v - 30)) / 69;
  return (
    <svg
      className="fx-radar"
      viewBox="0 0 360 286"
      role="img"
      aria-label={corners.map((k) => `${skillNames[k]} ${p.ratings[k]}`).join(", ")}
    >
      {[1, 0.8, 0.6, 0.4, 0.2].map((n) => (
        <polygon
          key={n}
          points={corners.map((_, i) => at(i, n * 101)).join(" ")}
          fill="#ffffff08"
          stroke="#ffffff26"
        />
      ))}
      <polygon
        points={corners.map((k, i) => at(i, reach(p.ratings[k]))).join(" ")}
        fill="var(--spot, #81caff)"
        fillOpacity=".45"
        stroke="#fff"
        strokeWidth="2"
      />
      {corners.map((k, i) => {
        const [x, y] = at(i, 126),
          side = i % 3 ? (x < 180 ? -15 : 15) : 0;
        return (
          <text key={k} textAnchor="middle" x={x + side} y={y - 3} fill="#d7d7dc" fontSize="14">
            {skillNames[k]}
            <tspan x={x + side} dy="17" fontSize="18" fontWeight="800" fill="#fff">
              {p.ratings[k]}
            </tspan>
          </text>
        );
      })}
    </svg>
  );
}
/** The overall in a ring that fills up to 99 */
export function Ring({
  value,
  text,
  label = "Overall",
}: {
  value: number;
  text: string;
  label?: string;
}) {
  return (
    <div className="fx-ring" role="img" aria-label={`${label} ${text}`}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="52" />
        <circle
          cx="60"
          cy="60"
          r="52"
          pathLength="99"
          strokeDasharray={`${value} 99`}
          data-band={band(value)}
        />
      </svg>
      <b data-long={text.length > 2 || undefined}>{text}</b>
      <small>{label}</small>
    </div>
  );
}
export function Skills({ p }: { p: Player }) {
  return (
    <div className="fx-skills">
      {skillsOf(p).map((k) => (
        <div key={k}>
          <span>{skillNames[k]}</span>
          <i>
            <i data-band={band(p.ratings[k])} style={{ width: p.ratings[k] + "%" }} />
          </i>
          <Rating v={p.ratings[k]} />
        </div>
      ))}
    </div>
  );
}
function tiles(l: League, p: Player): { list: [string, ReactNode][]; about: string } {
  const goalie = p.position === "G";
  const now = seasonOf(l, p);
  if (now) {
    const { s } = now,
      place = placeOf(l, p);
    return {
      list: goalie
        ? [
            ["GP", s.gp],
            ["Record", recordText(s)],
            ["SV%", threes(savePct(s))],
            ["GAA", num(gaa(s), 2)],
          ]
        : [
            ["GP", s.gp],
            ["Goals", s.g],
            ["Assists", s.a],
            ["Points", points(s)],
          ],
      about:
        (now.affiliate ? "With the affiliate" : s.playoffs ? "Playoffs" : "This season") +
        (place && place <= 100
          ? `, ${nth(place)} in ${goalie ? "save percentage" : "points"}`
          : ""),
    };
  }
  const w = p.status === "pool" || p.status === "rights" ? worldLines(l, p)[0] : undefined;
  if (w?.gp)
    return {
      list: goalie
        ? [
            ["GP", w.gp],
            ["Wins", w.w ?? 0],
            ["SV%", threes(savePct({ sa: w.sa ?? 0, ga: w.ga ?? 0 }))],
          ]
        : [
            ["GP", w.gp],
            ["Goals", w.g],
            ["Assists", w.a],
            ["Points", w.g + w.a],
          ],
      about: `${w.season === l.season ? "This season" : "Last season"}, ${w.team}`,
    };
  const last = p.career.at(-1);
  if (last?.gp)
    return {
      list: goalie
        ? [
            ["GP", last.gp],
            ["Record", recordText(last)],
            ["SV%", threes(savePct(last))],
            ["GAA", num(gaa(last), 2)],
          ]
        : [
            ["GP", last.gp],
            ["Goals", last.g],
            ["Assists", last.a],
            ["Points", points(last)],
          ],
      about: `Last played ${last.season}–${String(last.season + 1).slice(2)}`,
    };
  return { list: [], about: "No games played yet." };
}
/** The card beside a list or in a message. It has what decides most questions, and the way to the rest. */
export function Spotlight({
  l,
  p,
  children,
}: {
  l: League;
  p: Player;
  /** More buttons, such as a trade */
  children?: ReactNode;
}) {
  const club = p.clubId ? clubOf(l, p.clubId) : null;
  const { seen, now, ceiling, confidence } = known(l, p);
  const t = tiles(l, p);
  const signed = p.status === "club" || p.status === "minors";
  const facts = (
    [
      ["Age", ageOf(l, p)],
      [p.position === "G" ? "Catches" : "Shoots", p.shoots === "L" ? "Left" : "Right"],
      ["Size", sizeText(sizeOf(l, p))],
      ["Potential", ceiling],
      ["Morale", signed && moodText(moraleOf(p))],
      ["Scouted", seen && `${seen.known}%`],
      ["Confidence", confidence],
      [
        "Contract",
        p.contract
          ? `${money(hit(p))}, ${p.contract.years} year${p.contract.years > 1 ? "s" : ""}`
          : !seen && p.status !== "retired" && "None",
      ],
      ["Injury", !healthy(l, p) && `${p.injury!.description}, back ${backText(l, p)}`],
      ["Suspended", p.suspension && `${p.suspension.games} more games`],
      ["Trade request", p.request?.reason],
    ] as [string, ReactNode][]
  ).filter(([, v]) => v);
  return (
    <aside
      className="fx-spot"
      aria-label={`Card of ${p.name}`}
      style={{ "--spot": club?.field ?? "#34343a" } as CSSProperties}
    >
      <div className="fx-spot-in">
        <div className="fx-spot-hero">
          {club && <Crest club={club} size={220} />}
          <Portrait l={l} p={p} size={150} />
          <div>
            <span>{club ? clubName(club) : placeText(l, p)}</span>
            <h2>{p.name}</h2>
            <p>
              <Flag nation={p.nation} size={20} />
              {p.position}
              {club && ` #${p.number}`}
              {club && placeText(l, p) && `, ${placeText(l, p).toLowerCase()}`}
            </p>
          </div>
          <strong aria-label={seen ? "Overall, estimated" : "Overall"}>{now}</strong>
        </div>
        {t.list.length > 0 && (
          <dl className="fx-spot-tiles">
            {t.list.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="fx-spot-about">{t.about}</p>
        <div className="fx-actions">
          <button className="primary" onClick={() => openPlayer(p.id)}>
            Full profile
          </button>
          {club && <button onClick={() => openClub(club.id)}>Open {club.nickname}</button>}
          {seen && <button onClick={() => openTeam(teamOf(p))}>{teamOf(p)}</button>}
          {children}
        </div>
        {!seen && <Skills p={p} />}
        {!seen && p.position !== "G" && <Radar p={p} />}
        <dl className="fx-facts">
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {!seen && !!p.abilities?.length && (
          <ul className="fx-spot-gifts">
            {p.abilities.map((a) => (
              <li key={a.key} data-tier={a.tier} title={abilities[a.key].about}>
                {abilities[a.key].name} <small>{tierNames[a.tier]}</small>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
/** The same card for a club */
export function ClubSpotlight({ l, id }: { l: League; id: string }) {
  const club = clubOf(l, id),
    table = standings(l),
    row = table.find((r) => r.clubId === id)!,
    cap = payroll(l, id);
  const best = roster(l, id)
    .sort((a, b) => overall(b) - overall(a))
    .slice(0, 8);
  return (
    <aside
      className="fx-spot"
      aria-label={`Card of ${clubName(club)}`}
      style={{ "--spot": club.field } as CSSProperties}
    >
      <div className="fx-spot-in">
        <div className="fx-spot-hero" data-club>
          <Crest club={club} size={220} />
          <div>
            <span>{club.city}</span>
            <h2>{club.nickname}</h2>
            <p>{club.division}</p>
          </div>
        </div>
        <dl className="fx-spot-tiles">
          {(
            [
              ["Record", recordText(row)],
              ["Points", row.pts],
              ["GF", row.gf],
              ["GA", row.ga],
            ] as const
          ).map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <p className="fx-spot-about">
          {nth(table.indexOf(row) + 1)} in the league
          <Form list={row.form} />
        </p>
        <div className="fx-actions">
          <button className="primary" onClick={() => openClub(id)}>
            Open club
          </button>
        </div>
        <PlayerList l={l} list={best} />
        <dl className="fx-facts">
          <div>
            <dt>Cap space</dt>
            <dd data-bad={cap.space < 0 || undefined}>{money(cap.space)}</dd>
          </div>
          <div>
            <dt>Plan</dt>
            <dd>{club.plan}</dd>
          </div>
        </dl>
      </div>
    </aside>
  );
}
export const Form = ({ list }: { list: string[] }) => (
  <span className="form-pips">
    {list.slice(-5).map((f, k) => (
      <i key={k} data-outcome={f}>
        {f}
      </i>
    ))}
  </span>
);
/** Small cards in a list. Each opens its player. */
export function PlayerList({
  l,
  list,
  note,
  about,
  spread,
}: {
  l: League;
  list: Player[];
  note?: (p: Player) => ReactNode;
  /** The line under the name, instead of position and club */
  about?: (p: Player) => ReactNode;
  /** Fill the box it is in */
  spread?: boolean;
}) {
  if (!list.length) return <Empty>Nobody.</Empty>;
  return (
    <ul className={spread ? "fx-minis fx-spread" : "fx-minis"}>
      {list.map((p) => (
        <li key={p.id}>
          <button onClick={() => openPlayer(p.id)}>
            <Badge l={l} p={p} />
            <span>
              <strong>{p.name}</strong>
              <small>
                {about?.(p) ??
                  [p.position, p.clubId ? clubOf(l, p.clubId).short : placeText(l, p)].join(", ")}
              </small>
            </span>
            <b>{note?.(p) ?? known(l, p).now}</b>
          </button>
        </li>
      ))}
    </ul>
  );
}
/** The round picture in lists: the photo, or the club's crest */
export function Badge({ l, p, size }: { l: League; p: Player; size?: "big" | "small" }) {
  const art = useArt((s) => s.art);
  const club = p.clubId ? clubOf(l, p.clubId) : null;
  return (
    <span
      className="fx-badge"
      data-big={size === "big" || undefined}
      data-small={size === "small" || undefined}
      style={{ "--spot": club?.field ?? "#34343a" } as CSSProperties}
    >
      {art && faceOf(art, p) ? (
        <Face p={p} size={64} />
      ) : club ? (
        <Crest club={club} size={40} />
      ) : (
        p.position
      )}
    </span>
  );
}
