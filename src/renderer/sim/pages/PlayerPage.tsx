import type { CSSProperties } from "react";
import {
  ageOf,
  clubName,
  clubOf,
  healthy,
  hit,
  longDate,
  money,
  overall,
  seasonLabel,
  shortDate,
} from "../franchise/core.mts";
import { abilities, tierNames } from "../franchise/abilities.mts";
import { awardsOf } from "../franchise/form.mts";
import { callUp, release, sendDown } from "../franchise/market.mts";
import { clock, gaa, num, points, recordText, savePct, threes } from "../franchise/records.mts";
import { isRestricted } from "../franchise/restricted.mts";
import { moodText, moraleOf, moraleReasons } from "../franchise/morale.mts";
import { report } from "../franchise/scouting.mts";
import type { League, Player, SeasonLine } from "../franchise/types.mts";
import { Crest, Empty, Points, Rating } from "../ui/parts";
import { act, useFranchise } from "../ui/store";
import { Talks } from "./Contracts";
import { span } from "./Scouting";

const names = {
  skating: "Skating",
  shooting: "Shooting",
  passing: "Passing",
  puck: "Puck skills",
  defence: "Defence",
  physical: "Physical",
  faceoffs: "Faceoffs",
  goaltending: "Goaltending",
} as const;
export function PlayerPage({ l, p }: { l: League; p: Player }) {
  const club = p.clubId ? clubOf(l, p.clubId) : null;
  const pool = p.status === "pool";
  const seen = pool ? report(l, p) : null;
  const mine = p.clubId === l.user;
  const goalie = p.position === "G";
  const lines = [
    ...[l.playoffStats[p.id], l.stats[p.id], ...[...p.career].reverse()].map((s) => ({
      s,
      farm: false,
    })),
    ...[l.affiliate.stats[p.id], ...[...(p.minors ?? [])].reverse()].map((s) => ({
      s,
      farm: true,
    })),
  ].filter((x): x is { s: SeasonLine; farm: boolean } => !!x.s);
  const where = {
    club: "",
    minors: "Affiliate",
    rights: isRestricted(l, p) ? "Restricted free agent" : "Unsigned pick",
    free: "Free agent",
    pool: `${l.season + 1} draft prospect`,
    retired: "Retired",
  }[p.status];
  const facts: [string, string][] = [
    ["Age", `${ageOf(l, p)}, born ${shortDate(p.birth)} ${p.birth.slice(0, 4)}`],
    ["Nation", p.nation || "Unknown"],
    [goalie ? "Catches" : "Shoots", p.shoots === "L" ? "Left" : "Right"],
    [
      "Contract",
      p.contract
        ? `${money(p.contract.salary)}, ${p.contract.years} year${p.contract.years > 1 ? "s" : ""}${p.contract.noTrade ? ", no trade" : ""}${p.contract.entry ? ", entry level" : ""}`
        : "None",
    ],
    [
      "Drafted",
      p.drafted
        ? `${p.drafted.year}, round ${p.drafted.round}, ${p.drafted.overall} overall by ${clubOf(l, p.drafted.clubId).short}`
        : "Undrafted",
    ],
  ];
  if (p.home && l.clubs.some((c) => c.id === p.home))
    facts.splice(2, 0, ["Home club", clubName(clubOf(l, p.home))]);
  const won = pool ? [] : awardsOf(l, p.id, 99);
  if (won.length)
    facts.push(["Awards", won.map((a) => `${a.name} ${seasonLabel(a.year)}`).join(", ")]);
  if (p.request)
    facts.unshift(["Trade request", `${p.request.reason}, ${shortDate(p.request.date)}`]);
  if (p.contract?.retained?.length)
    facts.push([
      "Cap hit",
      `${money(hit(p))}. ${p.contract.retained.map((r) => `${clubOf(l, r.clubId).short} pay ${money(r.amount)}`).join(", ")}`,
    ]);
  if (!healthy(l, p))
    facts.unshift(["Injury", `${p.injury!.description}, back ${longDate(p.injury!.until)}`]);
  if (p.suspension)
    facts.unshift([
      "Suspension",
      `${p.suspension.reason}, ${p.suspension.games} game${p.suspension.games > 1 ? "s" : ""} left`,
    ]);
  const chart = [...p.growth, { season: l.season + 0.5, overall: overall(p) }];
  const low = Math.min(...chart.map((g) => g.overall)) - 3,
    high = Math.max(...chart.map((g) => g.overall), ageOf(l, p) < 27 ? p.potential : 0) + 2;
  const x = (i: number) => 20 + (i / Math.max(1, chart.length - 1)) * 260,
    y = (v: number) => 110 - ((v - low) / (high - low)) * 95;
  return (
    <main className="work fx-page">
      <div className="fx-actions">
        <button onClick={() => useFranchise.setState({ player: null })}>Back</button>
        {mine && p.status === "minors" && (
          <button onClick={() => act((n) => callUp(n, p.id), `${p.name} recalled.`)}>
            Call up
          </button>
        )}
        {mine && p.status === "club" && healthy(l, p) && (
          <button onClick={() => act((n) => sendDown(n, p.id))}>Send down</button>
        )}
        {mine && p.status === "rights" && (
          <button
            onClick={() =>
              confirm(`Give up your rights to ${p.name}?`) &&
              act((o) => {
                const n = structuredClone(o);
                release(n.players[p.id]);
                return n;
              })
            }
          >
            Renounce rights
          </button>
        )}
      </div>
      <header
        className="fx-player"
        style={{ "--field": club?.field ?? "#2b2b30" } as CSSProperties}
      >
        {club ? <Crest club={club} size={120} /> : null}
        <div>
          <span>
            {[club && clubName(club), where].filter(Boolean).join(", ")} · {p.position}
            {club && ` · #${p.number}`}
          </span>
          <h1>{p.name}</h1>
        </div>
        <dl>
          <div>
            <dt>Overall</dt>
            <dd>{seen ? span(seen.now) : overall(p)}</dd>
          </div>
          <div>
            <dt>Potential</dt>
            <dd>{seen ? span(seen.ceiling) : p.potential}</dd>
          </div>
        </dl>
      </header>
      <div className="fx-columns">
        <section>
          <h2>Details</h2>
          <dl className="fx-facts">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <h2>Ratings</h2>
          {seen ? (
            <Empty>
              Your scouts have watched {seen.known}% of what they need. Detailed ratings appear once
              the player is drafted.
            </Empty>
          ) : (
            <div className="fx-skills">
              {(Object.keys(names) as (keyof typeof names)[])
                .filter((k) => (goalie ? k === "goaltending" : k !== "goaltending"))
                .map((k) => (
                  <div key={k}>
                    <span>{names[k]}</span>
                    <i>
                      <i style={{ width: p.ratings[k] + "%" }} />
                    </i>
                    <Rating v={p.ratings[k]} />
                  </div>
                ))}
            </div>
          )}
        </section>
        {!pool && p.status !== "retired" && (
          <section>
            <h2>Abilities</h2>
            {p.abilities?.length ? (
              <dl className="fx-facts fx-gifts">
                {p.abilities.map((a) => (
                  <div key={a.key}>
                    <dt>
                      <b>{abilities[a.key].name}</b>
                      {abilities[a.key].about}
                    </dt>
                    <dd data-tier={a.tier}>{tierNames[a.tier]}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <Empty>None yet. A strong season or an award can earn one.</Empty>
            )}
          </section>
        )}
        {(p.status === "club" || p.status === "minors") && (
          <section>
            <h2>Morale</h2>
            <p>
              <strong>{moodText(moraleOf(p))}</strong>, {moraleOf(p)} of 100. It changes on the
              first of each month.
            </p>
            <Points
              rows={moraleReasons(l, p).map((r) => [r.label, r.by, (r.by > 0 ? "+" : "") + r.by])}
            />
          </section>
        )}
        {!pool && (
          <section>
            <h2>Development</h2>
            <svg
              viewBox="0 0 300 130"
              className="ax-chart"
              role="img"
              aria-label={"Overall by season: " + chart.map((g) => g.overall).join(", ")}
            >
              {ageOf(l, p) < 27 && (
                <>
                  <line
                    x1="20"
                    x2="280"
                    y1={y(p.potential)}
                    y2={y(p.potential)}
                    stroke="#ffffff55"
                    strokeDasharray="4 4"
                  />
                  <text x="280" y={y(p.potential) - 4} textAnchor="end" fontSize="9" fill="#b0b0b4">
                    Potential {p.potential}
                  </text>
                </>
              )}
              <polyline
                points={chart.map((g, i) => `${x(i)},${y(g.overall)}`).join(" ")}
                fill="none"
                stroke="var(--bl-accent)"
                strokeWidth="2.5"
              />
              {chart.map((g, i) => (
                <g key={g.season}>
                  <circle cx={x(i)} cy={y(g.overall)} r="3.5" fill="var(--bl-accent)" />
                  <text
                    x={x(i)}
                    y={y(g.overall) - 8}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill="#fff"
                  >
                    {g.overall}
                  </text>
                  <text x={x(i)} y="126" textAnchor="middle" fontSize="8.5" fill="#96969c">
                    {i === chart.length - 1 ? "Now" : seasonLabel(g.season)}
                  </text>
                </g>
              ))}
            </svg>
          </section>
        )}
        {(mine || p.status === "free") && !pool && (
          <Talks key={p.id + p.contract?.years} l={l} p={p} />
        )}
      </div>
      {!pool && (
        <section>
          <h2>Statistics</h2>
          {lines.length ? (
            <div className="sheet fx-sheet">
              <table>
                <thead>
                  <tr>
                    {[
                      "Season",
                      "Club",
                      "GP",
                      ...(goalie
                        ? ["Record", "SA", "GA", "SV%", "GAA", "GSAx", "SO"]
                        : ["G", "A", "PTS", "+/-", "S", "xG", "HIT", "BLK", "PIM", "TOI/G"]),
                    ].map((h) => (
                      <th key={h} data-text={h === "Season" || h === "Club"}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {lines.map(({ s, farm }) => (
                    <tr key={s.season + String(s.playoffs) + farm}>
                      <td>
                        {seasonLabel(s.season)}
                        {s.playoffs && " playoffs"}
                        {farm && " affiliate"}
                      </td>
                      <td data-text>{clubOf(l, s.clubId)?.short}</td>
                      <td>{s.gp}</td>
                      {(goalie
                        ? [
                            recordText(s),
                            s.sa,
                            s.ga,
                            threes(savePct(s)),
                            num(gaa(s), 2),
                            s.xga === null ? "—" : (s.xga - s.ga).toFixed(1),
                            s.so,
                          ]
                        : [
                            s.g,
                            s.a,
                            points(s),
                            s.plusMinus,
                            s.sog,
                            num(s.xg, 1),
                            s.hits,
                            s.blocks,
                            s.pim,
                            clock(s.toi / s.gp),
                          ]
                      ).map((v, i) => (
                        <td key={i}>{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No games yet.</Empty>
          )}
        </section>
      )}
    </main>
  );
}
