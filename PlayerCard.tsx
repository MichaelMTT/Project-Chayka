import { useId, type CSSProperties } from "react";
import type { Player, League } from "./main";
import { Avatar, Crest } from "./Workspace";
import { groups, ratingColor, surname, sweater } from "./cardModel.mjs";
import "./playerCard.css";

function Jersey({ p, club }: { p: Player; club: string }) {
  const id = useId(),
    { base, trim, ink } = sweater(club),
    name = surname(p.name);
  return (
    <svg className="pc-jersey" aria-hidden="true" viewBox="0 0 252 232">
      <defs>
        <path
          id={id + "shirt"}
          d="M94 9Q126 0 158 9L164 18 212 34 Q220 37 224 53 L251 174 213 189 195 114 201 223Q126 234 51 223L57 114 39 189 1 174 28 53Q32 37 40 34L88 18Z"
        />
        <linearGradient id={id + "shade"}>
          <stop stopOpacity=".42" />
          <stop offset=".18" stopColor="#fff" stopOpacity=".12" />
          <stop offset=".24" stopOpacity=".35" />
          <stop offset=".33" stopColor="#fff" stopOpacity=".04" />
          <stop offset=".65" stopOpacity=".06" />
          <stop offset=".76" stopOpacity=".32" />
          <stop offset=".84" stopColor="#fff" stopOpacity=".12" />
          <stop offset="1" stopOpacity=".46" />
        </linearGradient>
        <clipPath id={id + "mask"}>
          <use href={"#" + id + "shirt"} />
        </clipPath>
      </defs>
      <g clipPath={"url(#" + id + "mask)"}>
        <rect width="252" height="232" fill={base} />
        <path d="M0 39Q126 17 252 39V0H0Z" fill={trim} />
        <path
          d="M88 8Q126 35 164 8M-3 127L54 145M255 127L198 145M50 196Q126 204 202 196"
          stroke={ink}
          strokeWidth="19"
          fill="none"
        />
        <path
          d="M-3 127L54 145M255 127L198 145M50 196Q126 204 202 196"
          stroke={trim}
          strokeWidth="11"
          fill="none"
        />
        <path
          d="M36 35Q60 57 57 114M216 35Q192 57 195 114"
          fill="none"
          stroke="#000"
          opacity=".35"
          strokeWidth="2"
        />
        <text
          x="126"
          y="65"
          fill={ink}
          fontSize="18"
          fontWeight="900"
          textAnchor="middle"
          letterSpacing="1"
          textLength={Math.min(133, Math.max(36, name.length * 13))}
          lengthAdjust="spacingAndGlyphs"
        >
          {name}
        </text>
        {p.bio.number != null && (
          <text
            x="126"
            y="168"
            fill={ink}
            textAnchor="middle"
            stroke={trim}
            strokeWidth="5"
            paintOrder="stroke"
            fontSize="105"
            fontWeight="1000"
            textLength={p.bio.number > 9 ? 114 : 54}
            lengthAdjust="spacingAndGlyphs"
          >
            {p.bio.number}
          </text>
        )}
        <use href={"#" + id + "shirt"} fill={"url(#" + id + "shade)"} />
      </g>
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
        <small>OVR / 99</small>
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
        <div className="pc-bio">
          {[
            years != null ? years + " yrs" : null,
            b.birth &&
              new Date(b.birth + "T12:00:00Z").toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
                timeZone: "UTC",
              }),
            b.height,
            b.weight,
            b.hand && (p.position === "G" ? "Catches " : "Shoots ") + b.hand,
            b.nationality,
          ]
            .filter(Boolean)
            .map((v) => (
              <span key={v}>{v}</span>
            ))}
        </div>
        <div className="pc-draft">
          <b>Draft</b> {b.draft ?? "—"}
        </div>
      </div>
      <Overall value={b.overall} />
      <div className="pc-facts">
        {[
          ["Potential", b.potential],
          ["Contract", contract],
          ["Rights holder", p.owner >= 0 ? d.teams[p.owner] : null],
        ].map(([k, v]) => (
          <div key={k}>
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
        "Attribute averages out of 99. " +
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
            .map((a, i) => point(i, (101 * a.average!) / 99))
            .join(" ")}
          fill="var(--club-accent,#81caff)"
          fillOpacity=".19"
          stroke="var(--club-accent,#81caff)"
          strokeWidth="2"
        />
      )}
      {axes.map((a, i) => {
        const [x, y] = point(i, (101 * (a.average ?? 0)) / 99),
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
export function CardSkills({ p }: { p: Player }) {
  const { axes, other } = groups(p.bio.attributes, p.position === "G");
  return (
    <section className="pc-skills" aria-label="Attributes">
      <div className="pc-chart">
        <h2>Skill profile</h2>
        <Radar axes={axes} />
        <small>Category averages · out of 99</small>
      </div>
      <div className="pc-grid">
        {axes.map((a) => (
          <Ratings key={a.label} group={a} />
        ))}
        {other.rows.length > 0 && <Ratings group={other} />}
      </div>
    </section>
  );
}
