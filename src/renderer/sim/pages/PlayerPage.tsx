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
import { leagueValues } from "../analytics/value.mts";
import { abilities, tierNames } from "../franchise/abilities.mts";
import { awardsOf } from "../franchise/form.mts";
import { toggleKeep } from "../franchise/assistant.mts";
import { callUp, dealText, release, sendDown, toggleBlock } from "../franchise/market.mts";
import { clock, gaa, num, points, recordText, savePct, threes } from "../franchise/records.mts";
import { isRestricted } from "../franchise/restricted.mts";
import {
  moodText,
  moraleGoal,
  moraleOf,
  moraleReasons,
  natureOf,
  natures,
} from "../franchise/morale.mts";
import { report } from "../franchise/scouting.mts";
import type { CareerTotal, League, Player, SeasonLine } from "../franchise/types.mts";
import { Crest, Empty, Face, Flag, Points, Rating } from "../ui/parts";
import { act, back, propose, switchPlayer, useFranchise, openClub } from "../ui/store";
import { ClauseEditor } from "../ui/ClauseEditor";
import { expiring, Talks } from "./Contracts";
import { ceilingOf, likely } from "../franchise/growth.mts";
import { POTENTIAL, span } from "../ui/bits";
import { Outside } from "./World";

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
  const mood = moraleReasons(l, p);
  const goalie = p.position === "G";
  // Opened from the extension list, the page moves straight on to the next player.
  const working = useFranchise((s) => s.page === "Contracts" && s.tab.Contracts === "Extensions");
  const queue = working ? expiring(l) : [],
    at = queue.findIndex((q) => q.id === p.id);
  const before = queue[at - 1],
    after = queue[at + 1];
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
  const totals = (
    [
      ["Career", p.totals?.regular],
      ["Career playoffs", p.totals?.playoffs],
      ["Career affiliate", p.totals?.affiliate],
    ] as [string, CareerTotal | undefined][]
  ).filter((x): x is [string, CareerTotal] => !!x[1]);
  const cells = (s: SeasonLine | CareerTotal) =>
    (goalie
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
    ).map((v, i) => <td key={i}>{v}</td>);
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
    ["Contract", dealText(l, p)],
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
  const v = leagueValues(l).values.get(p.id);
  if (v) {
    const { perWin } = leagueValues(l);
    facts.push([
      "Value this season",
      `${v.war.toFixed(1)} wins above replacement, ± ${(v.error / perWin).toFixed(1)}`,
    ]);
  }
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
  const level = likely(l, p),
    top = ceilingOf(l, p),
    open = top > overall(p);
  const low = Math.min(...chart.map((g) => g.overall)) - 3,
    high = Math.max(...chart.map((g) => g.overall), open ? top : 0) + 2;
  const x = (i: number) => 20 + (i / Math.max(1, chart.length - 1)) * 260,
    y = (v: number) => 110 - ((v - low) / (high - low)) * 95;
  return (
    <main className="work fx-page">
      <div className="fx-actions">
        <button onClick={back}>Back</button>
        {working && (
          <>
            <button disabled={!before} onClick={() => switchPlayer(before!.id)}>
              Previous extension
            </button>
            <button
              className={at < 0 ? "primary" : undefined}
              disabled={!after}
              onClick={() => switchPlayer(after!.id)}
            >
              Next extension{after ? `: ${after.name}` : ""}
            </button>
            <span className="fx-muted">{queue.length} left to sign</span>
          </>
        )}
        {p.clubId && ["club", "minors", "rights"].includes(p.status) && (
          <button onClick={() => propose(p.id)}>
            {mine ? "Offer in a trade" : "Propose a trade"}
          </button>
        )}
        {mine && p.contract && (
          <button onClick={() => act((n) => toggleBlock(n, p.id))}>
            {l.block.includes(p.id) ? "Take off the trade block" : "Put on the trade block"}
          </button>
        )}
        {mine && p.status === "minors" && (
          <button onClick={() => act((n) => callUp(n, p.id), `${p.name} recalled.`)}>
            Call up
          </button>
        )}
        {mine && p.status === "club" && healthy(l, p) && (
          <button onClick={() => act((n) => sendDown(n, p.id))}>Send down</button>
        )}
        {mine && p.contract && (
          <button onClick={() => act((n) => toggleKeep(n, p.id))}>
            {l.assistant?.keep.includes(p.id)
              ? "Let the assistant send down"
              : "Never let the assistant send down"}
          </button>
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
        <Face p={p} size={230} />
        <div>
          <span>
            <Flag nation={p.nation} size={24} />
            {club && (
              <button className="fx-name" onClick={() => openClub(club.id)}>
                {clubName(club)}
              </button>
            )}
            {club && where && ", "}
            {where} · {p.position}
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
            <dd title={seen ? undefined : POTENTIAL}>{span(seen ? seen.ceiling : [level, top])}</dd>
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
              <strong>{moodText(moraleOf(p))}</strong>, {moraleOf(p)} of 100, heading for{" "}
              {moraleGoal(mood)}. It changes every Monday.
            </p>
            <p className="fx-muted">
              {natureOf(p)}: {natures[natureOf(p)]}
            </p>
            <Points rows={mood.map((r) => [r.label, r.by, (r.by > 0 ? "+" : "") + r.by])} />
            {mine && mood.some((r) => r.help) && (
              <p className="fx-muted">
                What helps: {[...new Set(mood.flatMap((r) => r.help ?? []))].join(" ")}
              </p>
            )}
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
              {open && (
                <>
                  <rect
                    x="20"
                    width="260"
                    y={y(top)}
                    height={Math.max(1, y(level) - y(top))}
                    fill="#ffffff1f"
                  />
                  <text x="280" y={y(top) - 4} textAnchor="end" fontSize="9" fill="#b0b0b4">
                    Potential {span([level, top])}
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
        {l.config.commissioner && p.contract && (
          <ClauseEditor key={p.id + JSON.stringify(p.contract.clause)} l={l} p={p} />
        )}
      </div>
      {!pool && (
        <section>
          <h2>Statistics</h2>
          {lines.length || totals.length ? (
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
                      {cells(s)}
                    </tr>
                  ))}
                  {totals.map(([label, t]) => (
                    <tr key={label}>
                      <td>
                        {label}, {t.seasons} season{t.seasons > 1 && "s"}{" "}
                        <span className="fx-muted">
                          {seasonLabel(t.first)}
                          {t.last > t.first && ` to ${seasonLabel(t.last)}`}
                        </span>
                      </td>
                      <td data-text>{t.clubs.map((id) => clubOf(l, id)?.short).join(", ")}</td>
                      <td>{t.gp}</td>
                      {cells(t)}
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
      <Outside l={l} p={p} />
    </main>
  );
}
