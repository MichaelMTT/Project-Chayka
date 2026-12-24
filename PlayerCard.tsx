import { useId, useEffect, useState, type CSSProperties } from "react";
import type { Player, League } from "./main";
import { Avatar, Crest } from "./Workspace";
import {
  accuracy,
  savedDetails,
  countries,
  radarRadius,
  groups,
  ratingColor,
  surname,
  sweater,
} from "./cardModel.mjs";
import "./playerCard.css";

function Jersey({ p, club }: { p: Player; club: string }) {
  const id = useId(),
    { base, trim, ink } = sweater(club),
    name = surname(p.name);
  const ducks = club === "Anaheim Ducks",
    blues = club === "St. Louis Blues";
  const shoulders = [
    "Boston Bruins",
    "Nashville Predators",
    "Colorado Avalanche",
    "Edmonton Oilers",
    "Seattle Kraken",
    "Columbus Blue Jackets",
    "Minnesota Wild",
    "Winnipeg Jets",
  ].includes(club);
  const stripe = ducks ? "#bb9564" : trim;
  const yoke = shoulders ? trim : base;
  const sleeves = club === "Philadelphia Flyers" ? trim : base;
  return (
    <svg className="pc-jersey" aria-hidden="true" viewBox="0 0 246 222">
      <defs>
        <path
          id={id + "body"}
          d="M95 6Q123 17 151 6L195 20Q208 23 213 39L243 177Q229 186 209 189L187 108Q184 153 192 211Q123 230 54 211Q62 153 59 108L37 189Q17 186 3 177L33 39Q38 23 51 20Z"
        />
        <linearGradient id={id + "fabric"}>
          <stop stopColor="#000" stopOpacity=".35" />
          <stop offset=".24" stopColor="#000" stopOpacity=".11" />
          <stop offset=".49" stopColor="#fff" stopOpacity=".13" />
          <stop offset=".73" stopColor="#fff" stopOpacity=".03" />
          <stop offset="1" stopColor="#000" stopOpacity=".39" />
        </linearGradient>
        <clipPath id={id + "mask"}>
          <use href={"#" + id + "body"} />
        </clipPath>
      </defs>
      <g clipPath={"url(#" + id + "mask)"} fill={base}>
        <rect width="246" height="222" />
        <path
          fill={sleeves}
          d="M0 0H40L58 118L30 190H0ZM246 0H206L188 118L216 190H246Z"
        />
        <path fill={yoke} d="M0 0H246V48L200 36Q123 23 46 36L0 48Z" />
        <path
          d="M91 7Q123 30 155 7"
          stroke={ink}
          strokeWidth="11"
          fill="none"
        />
        <path
          d="M91 5Q123 26 155 5"
          stroke={ducks ? "#141518" : trim}
          strokeWidth="8"
          fill="none"
        />
        <g fill="none">
          <path
            d="M0 147L57 161M189 161L246 147M51 198Q123 213 195 198"
            stroke={ducks ? "#16181b" : blues ? "#071e46" : ink}
            strokeWidth="30"
          />
          <path
            d="M0 141L57 155M189 155L246 141M51 192Q123 207 195 192"
            stroke={ink}
            strokeWidth="19"
          />
          <path
            d="M0 141L57 155M189 155L246 141M51 192Q123 207 195 192"
            stroke={stripe}
            strokeWidth="11"
          />
          <path
            d="M45 24Q57 56 59 108M201 24Q189 56 187 108M5 172L38 182M208 182L241 172"
            stroke="#000"
            strokeWidth="3"
            opacity=".18"
          />
        </g>
        <rect width="246" height="222" fill={"url(#" + id + "fabric)"} />
        <g
          fill={ink}
          fontWeight="900"
          textAnchor="middle"
          fontFamily="Arial, sans-serif"
        >
          <text
            x="123"
            y="59"
            fontSize="21"
            letterSpacing="1"
            textLength={Math.min(130, Math.max(40, name.length * 15))}
            lengthAdjust="spacingAndGlyphs"
          >
            {name}
          </text>
          {p.bio.number != null && (
            <>
              <text
                x="123"
                y="158"
                fontSize="110"
                stroke={trim}
                strokeWidth="3.5"
                paintOrder="stroke"
                textLength={p.bio.number > 9 ? 113 : 57}
                lengthAdjust="spacingAndGlyphs"
              >
                {p.bio.number}
              </text>
              {[35, 211].map((x) => (
                <text
                  key={x}
                  x={x}
                  y="88"
                  fontSize="20"
                  transform={`rotate(${x < 100 ? 16 : -16} ${x} 82)`}
                >
                  {p.bio.number}
                </text>
              ))}
            </>
          )}
        </g>
      </g>
      <use
        href={"#" + id + "body"}
        fill="none"
        stroke="#ffffff35"
        strokeWidth="1.5"
      />
    </svg>
  );
}
function Overall({ value }: { value: number | null }) {
  const color = value == null ? "#aab4c7" : ratingColor(value);
  return (
    <div
      className="pc-overall"
      aria-label={
        value == null ? "Overall unavailable" : value + " overall out of 99"
      }
    >
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle
          cx="60"
          cy="60"
          r="53"
          fill="none"
          stroke="#ffffff18"
          strokeWidth="8"
        />
        {value != null && (
          <circle
            cx="60"
            cy="60"
            r="53"
            fill="none"
            stroke={color}
            strokeWidth="8"
            strokeLinecap="round"
            pathLength="99"
            strokeDasharray={value + " 99"}
            transform="rotate(-90 60 60)"
          />
        )}
      </svg>
      <div>
        <b style={{ color }}>{value ?? "—"}</b>
        <small>OVR</small>
      </div>
    </div>
  );
}

export function CardHero({
  p,
  d,
  years,
  contract,
}: {
  p: Player;
  d: League;
  years: number | null;
  contract: string;
}) {
  const b = p.bio,
    club = d.teams[p.team] ?? "Unassigned",
    palette = sweater(club);
  const country =
    b.nationality && Object.hasOwn(countries, b.nationality)
      ? countries[b.nationality]
      : null;
  const [extras, setExtras] = useState<{
    precision?: number;
    edge?: string;
  } | null>();
  useEffect(() => {
    let active = true;
    setExtras(undefined);
    window.ice
      .edit("fields", {
        version: d.version,
        offset: p.offset,
        playerId: p.playerId,
        values: {},
      })
      .then((result) => {
        if (!active) return;
        setExtras(savedDetails(result as Parameters<typeof savedDetails>[0]));
      })
      .catch(() => {
        if (active) setExtras(null);
      });
    return () => {
      active = false;
    };
  }, [d.version, p.offset, p.playerId]);
  const confidence = accuracy(extras?.precision, years);
  const born =
    b.birth &&
    new Date(b.birth + "T12:00:00Z").toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });

  return (
    <div
      className="pc-hero"
      style={{ "--home": palette.base } as CSSProperties}
    >
      <div className="pc-art">
        <Jersey p={p} club={club} />
        <Avatar p={p} large />
      </div>
      <div className="pc-info">
        <div className="pc-team">
          <Crest d={d} team={p.team} />
          {[
            club,
            [p.position, b.secondary].filter(Boolean).join("/"),
            b.number != null ? "#" + b.number : null,
            b.style,
          ]
            .filter(Boolean)
            .join("  ·  ")}
        </div>
        <h1>{p.name}</h1>
        <dl className="pc-bio">
          <div>
            <dt>Born</dt>
            <dd>
              {born ?? "—"}
              {years != null ? " (" + years + ")" : ""}
            </dd>
          </div>
          <div>
            <dt>Height</dt>
            <dd>{b.height ?? "—"}</dd>
          </div>
          <div>
            <dt>Weight</dt>
            <dd>{b.weight ?? "—"}</dd>
          </div>
          <div>
            <dt>Draft</dt>
            <dd>{b.draft ?? "—"}</dd>
          </div>
          <div>
            <dt>{p.position === "G" ? "Catches" : "Shoots"}</dt>
            <dd>{b.hand ?? "—"}</dd>
          </div>
          <div>
            <dt>Nationality</dt>
            <dd>
              {country && (
                <img
                  alt=""
                  src={
                    new URL(`./cardFlags/${country}.svg`, import.meta.url).href
                  }
                />
              )}
              {b.nationality ?? "—"}
            </dd>
          </div>
        </dl>
      </div>
      <Overall value={b.overall} />
      <div className="pc-facts">
        {[
          ["Potential", b.potential],
          [
            "Accuracy",
            !b.potential
              ? "—"
              : confidence
                ? confidence.estimatedExact
                  ? "Exact (est.)"
                  : confidence.stored
                : extras === undefined
                  ? "…"
                  : "Unavailable",
          ],
          ["Contract", contract],
          ["Rights holder", p.owner >= 0 ? d.teams[p.owner] : null],
          [
            "X-Factors",
            extras?.edge
              ? "Elite Edges · " + extras.edge + " (experimental)"
              : extras === undefined
                ? "…"
                : "Unavailable",
          ],
        ].map(([k, v]) => (
          <div
            key={k}
            title={
              k === "Accuracy" && confidence?.estimatedExact
                ? "Estimated from age 27+. Stored accuracy: " +
                  confidence.stored
                : k === "X-Factors"
                  ? "Only verified Elite Edges layouts are recognized. Other abilities may be present."
                  : undefined
            }
          >
            <small>{k}</small>
            <strong>{v ?? "—"}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

type Axis = ReturnType<typeof groups>["axes"][number];
function Radar({ axes }: { axes: Axis[] }) {
  const point = (i: number, r: number) => [
    180 + Math.sin((i * Math.PI) / 3) * r,
    143 - Math.cos((i * Math.PI) / 3) * r,
  ];
  const shape = (r: number) => axes.map((_, i) => point(i, r)).join(" ");
  return (
    <svg
      className="pc-radar"
      viewBox="0 0 360 286"
      role="img"
      aria-label={
        "Category averages, radar starts at 50. " +
        axes.map((a) => a.label + " " + (a.average ?? "unavailable")).join(", ")
      }
    >
      {[1, 0.8, 0.6, 0.4, 0.2].map((n) => (
        <polygon
          key={n}
          points={shape(n * 101)}
          fill="#8caadb08"
          stroke="#394355"
        />
      ))}
      {axes.map((a, i) => {
        const [x, y] = point(i, 101);
        return (
          <line
            key={a.label}
            x1="180"
            y1="143"
            x2={x}
            y2={y}
            stroke="#40495b"
          />
        );
      })}
      {axes.every((a) => a.average != null) && (
        <polygon
          points={axes
            .map((a, i) => point(i, 101 * radarRadius(a.average!)))
            .join(" ")}
          fill="var(--club-accent,#81caff)"
          fillOpacity=".19"
          stroke="var(--club-accent,#81caff)"
          strokeWidth="2"
        />
      )}
      {axes.map((a, i) => {
        const [x, y] = point(i, 101 * radarRadius(a.average ?? 0)),
          [lx, ly] = point(i, 126),
          color = a.average == null ? "#abb6c6" : ratingColor(a.average);
        return (
          <g key={a.label}>
            {a.average != null && (
              <circle
                cx={x}
                cy={y}
                r="4.5"
                fill={color}
                stroke="#121923"
                strokeWidth="2"
              />
            )}
            <text
              textAnchor="middle"
              x={i % 3 ? lx + (lx < 180 ? -13 : 13) : lx}
              y={ly - 3}
              fill="#d7dfec"
              fontSize="14"
              fontWeight="600"
            >
              {a.label}
              <tspan
                x={i % 3 ? lx + (lx < 180 ? -13 : 13) : lx}
                dy="16"
                fontSize="17"
                fill={color}
                fontWeight="850"
              >
                {a.average ?? "—"}
              </tspan>
            </text>
          </g>
        );
      })}
    </svg>
  );
}
function Ratings({ group }: { group: Axis }) {
  return (
    <div className="pc-group">
      <h3>
        {group.label}
        <span
          style={{
            color:
              group.average == null ? undefined : ratingColor(group.average),
          }}
        >
          {group.average ?? "—"}
        </span>
      </h3>
      {group.rows.map(({ name, value }) => (
        <div className="pc-row" key={name}>
          <span>{name}</span>
          <i aria-hidden="true">
            <i
              style={{
                background: ratingColor(value),
                width: (100 * value) / 99 + "%",
              }}
            />
          </i>
          <b style={{ color: ratingColor(value) }}>{value}</b>
        </div>
      ))}
      {!group.rows.length && <span>Unavailable</span>}
    </div>
  );
}
export function CardSkills({ p, compact = false }: { p: Player; compact?: boolean }) {
  const { axes, other } = groups(p.bio.attributes, p.position === "G");
  return (
    <section className="pc-skills" aria-label="Attributes">
      <div className="pc-chart">
        <h2>Skill profile</h2>
        <Radar axes={axes} />
        <small>Category averages</small>
      </div>
      {!compact && <div className="pc-grid">
        {axes.map((a) => (
          <Ratings key={a.label} group={a} />
        ))}
        {other.rows.length > 0 && <Ratings group={other} />}
      </div>}
    </section>
  );
}
