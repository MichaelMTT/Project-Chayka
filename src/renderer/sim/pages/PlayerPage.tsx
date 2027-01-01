import { collegeHistory } from "../franchise/collegeHistory.mts";
import { lastCollegeLine } from "../franchise/collegeSeason.mts";
import { PlayerEvidence } from "../ui/PlayerEvidence";
import { AttributeEstimates } from "../ui/AttributeEstimates";
import { destination } from "../franchise/draftEligibility.mts";
import { PlayerTransactions } from "./PlayerTransactions";
import { CareerWatch } from "../ui/WorldWatch";
import { playingTeam } from "../franchise/people.mts";
import { positionSummary } from "../franchise/familiarity.mts";
import { Fragment, useState, type CSSProperties, type ReactNode } from "react";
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
import { agentFor, viewOf } from "../franchise/agents.mts";
import { awardsOf } from "../franchise/form.mts";
import { friendsOf } from "../franchise/friends.mts";
import { leadership, letterOf } from "../franchise/leaders.mts";
import { toggleKeep } from "../franchise/assistant.mts";
import { callUp, seekingNhl, dealText, release, toggleBlock } from "../franchise/market.mts";
import { clock, gaa, num, points, recordText, savePct, threes } from "../franchise/records.mts";
import { moodText, moraleGoal, moraleOf, moraleReasons } from "../franchise/morale.mts";
import { rumorOf } from "../franchise/rumors.mts";
import { currentTeam } from "../franchise/hockeyWorld.mts";
import { inWorld, worldLines } from "../franchise/world.mts";
import { sizeOf, sizeText } from "../franchise/size.mts";
import { staffJob } from "../franchise/secondCareers.mts";
import { backText } from "../franchise/medical.mts";
import type { CareerTotal, League, Player, SeasonLine } from "../franchise/types.mts";
import { Grid, Panel } from "../ui/Layout";
import { Jersey } from "../ui/Jersey";
import { Crest, Empty, Flag, Points, Tabs, useHasFace } from "../ui/parts";
import { known, placeText, Portrait, Radar, Ring, Skills } from "../ui/PlayerCard";
import { peakYears } from "../franchise/peaks.mts";
import { PeakList } from "../ui/Peaks";
import { PlayerPlan } from "../ui/Plans";
import { SendDown } from "../ui/SendDown";
import { Sure } from "../ui/Sure";
import {
  act,
  back,
  keep,
  markExtensionReviewed,
  nextExtension,
  openClub,
  openPage,
  openWorld,
  propose,
  switchPlayer,
  useFranchise,
} from "../ui/store";
import { ClauseEditor } from "../ui/ClauseEditor";
import { promiseState, promiseText } from "../franchise/promises.mts";
import { expiring, Talks } from "./Contracts";
import { Person, span, Team } from "../ui/bits";
import { WorldProgress } from "../ui/WorldProgress";
import { useBoard } from "./ProspectBoard";
import { ProspectCompare, type Row } from "./ProspectCompare";
import { savedOpinion } from "../franchise/viewerKnowledge.mts";
import { learningEvidence } from "../franchise/learningEvidence.mts";
import { boardScore } from "../franchise/scouting.mts";
import { evenly } from "../franchise/scoutViews.mts";

// Never let an unseen neighbour change an observed player's rank on the profile.
// Keep shortlist and compare callbacks bound to the actual career and board rows.
function profileReport(l: League, p: Player) {
  const observation = savedOpinion(l, p.id);
  if (!observation) return null;
  const { v, coverage, date } = observation;
  const learns = learningEvidence(l, p.id)?.pace?.label ?? null;
  return {
    ...v,
    date,
    known: Math.round(coverage),
    learns,
    rank: boardScore(...v.estimate, learns),
  };
}
function ProfilePeers({ l, p }: { l: League; p: Player }) {
  const { board, listButton, compareButton } = useBoard(l);
  const actions = (r: Row) => (
    <span className="fx-move">
      {listButton(r)}
      {compareButton(r)}
    </span>
  );
  const original = new Map(board.map((r) => [r.p.id, r]));
  const ranked = board
    .flatMap((row) => {
      const r = profileReport(l, row.p);
      return r && !row.p.estimatedBirth ? [{ ...row, r }] : [];
    })
    .sort((a, b) => b.r.rank - a.r.rank || evenly(a.p.id, b.p.id))
    .map((row, i) => ({ ...row, rank: i + 1 }));
  const at = ranked.findIndex((row) => row.p.id === p.id);
  if (at < 0 || ranked.length < 2) {
    const row = original.get(p.id);
    return (
      <>
        <p className="fx-muted">
          {at < 0
            ? "No comparison available for this player."
            : "Another dated report is needed for comparison."}
        </p>
        {row && actions(row)}
      </>
    );
  }
  const start = Math.max(0, Math.min(at - 1, ranked.length - 3));
  return (
    <ProspectCompare
      l={l}
      rows={ranked.slice(start, start + 3)}
      actions={(r) => actions(original.get(r.p.id)!)}
    />
  );
}
import { recallKey } from "./RecallAdvice";
import { affiliateView } from "../franchise/affiliate.mts";
import "./PlayerAbilities.css";

import { DevelopmentReport } from "../ui/DevelopmentReport";
import { developmentEligible } from "../franchise/prospectDevelopment.mts";
const views = ["Overview", "Statistics", "Abilities", "Personality"] as const;

export function PlayerPage({
  l,
  p,
  first = "Overview",
}: {
  l: League;
  p: Player;
  first?: (typeof views)[number];
}) {
  const club = p.clubId ? clubOf(l, p.clubId) : null;
  const pool = p.status === "pool";
  const existing = pool ? null : known(l, p);
  const seen = pool ? profileReport(l, p) : null;
  const now = existing?.now ?? (seen ? span(seen.now) : "?"),
    ceiling = existing?.ceiling ?? (seen ? span(seen.ceiling) : "?"),
    peak = existing?.peak,
    confidence = existing ? existing.confidence : (seen?.confidence ?? "Unknown"),
    rights = existing?.rights;
  const drafted = p.drafted?.clubId === l.user ? l.scouting.drafted?.[p.id] : undefined;
  const mine = p.clubId === l.user;
  const offers = (mine || seekingNhl(p)) && !pool;
  const mood = mine ? moraleReasons(l, p) : [];
  const close = p.clubId && p.status === "club" ? friendsOf(l, p.clubId).get(p.id)! : [];
  const goalie = p.position === "G";
  // Opened from the extension list, the page moves straight on to the next player.
  const working = useFranchise((s) => s.page === "Contracts" && s.tab.Contracts === "Extensions");
  const order = useFranchise((s) => s.trail.at(-1)?.playerOrder);
  const eligible = new Set(working ? expiring(l).map((q) => q.id) : []);
  // A signed player leaves the table. Keep their place until we move on.
  const queue = (order ?? [...eligible]).filter((id) => id === p.id || eligible.has(id));
  const at = queue.indexOf(p.id);
  const reviewed = useFranchise((s) => s.reviewedExtensions);
  const before = l.players[queue[at - 1]];
  const nextId = working ? nextExtension(l, queue.slice(at + 1), reviewed) : undefined;
  const after = nextId ? l.players[nextId] : undefined;
  const [expandedLine, expandLine] = useState("");
  const lines = [
    ...[l.playoffStats[p.id], l.stats[p.id], ...[...p.career].reverse()].map((s) => ({
      s,
      farm: false,
    })),
    ...[
      l.affiliate.playoffStats[p.id],
      l.affiliate.stats[p.id],
      ...[...(p.minors ?? [])].reverse(),
    ].map((s) => ({
      s,
      farm: true,
    })),
  ]
    .filter((x): x is { s: SeasonLine; farm: boolean } => !!x.s)
    // One career in one order, whichever league it was in.
    .sort((a, b) => b.s.season - a.s.season);
  const totals = (
    [
      ["Career", p.totals?.regular],
      ["Career playoffs", p.totals?.playoffs],
      ["Career AHL", p.totals?.affiliate],
      ["Career AHL playoffs", p.totals?.affiliatePlayoffs],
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
  const juniorOnly =
    !pool && !lines.length && !totals.length && (inWorld(l, p) || !!worldLines(l, p).length);
  const where = placeText(l, p);
  // Transaction history remains available after retirement and before signing.
  const signed = p.status === "club" || p.status === "minors";
  const [tab, show] = useState<(typeof views)[number] | "Development" | "Transactions">(first);
  const eligibleReport = !rights && developmentEligible(l, p);
  const view =
    tab === "Development"
      ? eligibleReport
        ? tab
        : "Overview"
      : rights && (tab === "Abilities" || tab === "Personality")
        ? "Overview"
        : pool && tab !== "Transactions"
          ? "Overview"
          : tab;
  const showBio = view === "Overview" || view === "Personality";
  const photo = useHasFace(l, p);
  const team = playingTeam(l, p);
  const badge = team ?? club;
  const plays = currentTeam(l, p);
  const location = destination(l, p);
  const collegeLine = lastCollegeLine(l, p);
  const review = collegeHistory(l, p);
  const bio: [string, ReactNode][] = [
    [
      "Born",
      p.estimatedBirth
        ? "Unknown"
        : `${shortDate(p.birth)} ${p.birth.slice(0, 4)}, age ${ageOf(l, p)}`,
    ],
    [
      "Nation",
      <>
        <Flag nation={p.nation} size={22} />
        {p.nation || "Unknown"}
      </>,
    ],
    [goalie ? "Catches" : "Shoots", p.shoots === "L" ? "Left" : "Right"],
    ["Size", sizeText(sizeOf(l, p), true)],
    [
      "Drafted",
      p.drafted
        ? `${p.drafted.year}, round ${p.drafted.round}, ${p.drafted.overall} overall by ${clubOf(l, p.drafted.clubId).short}`
        : pool
          ? "Not yet"
          : "Undrafted",
    ],
  ];
  // Real players come without their draft, and nobody should read that as a fact.
  if (
    !pool &&
    !p.drafted &&
    l.source.kind !== "original" &&
    p.growth[0]?.season === l.config.startYear
  )
    bio.pop();
  const strip = (
    [
      ["Potential", ceiling],
      ["Last report", seen ? longDate(seen.date) : rights?.date],
      ["Scouted", seen && `${seen.known}%`],
      ["Confidence", confidence],
      [
        "NHL rights",
        p.status === "rights" && club && (
          <button className="fx-name" onClick={() => openClub(club.id, "NHL")}>
            <span className="fx-club">
              <Crest club={club} size={24} />
              {clubName(club)}
            </span>
          </button>
        ),
      ],
      [
        "Current team",
        plays ? (
          <>
            <Team name={plays.team} league={plays.league.id} />{" "}
            <button className="fx-name" onClick={() => openWorld(plays.league.id)}>
              {plays.league.name}
            </button>
          </>
        ) : (
          (pool || (p.status === "rights" && !p.contract)) && "Not listed"
        ),
      ],
      [
        "Cap hit",
        p.contract &&
          `${money(hit(p))}, ${p.contract.years} year${p.contract.years > 1 ? "s" : ""}`,
      ],
      ["Morale", (p.status === "club" || p.status === "minors") && moodText(moraleOf(p))],
    ] as [string, ReactNode][]
  ).filter(([, v]) => v);
  const facts: [string, string][] = pool ? [] : [["Contract", dealText(l, p)]];
  if (!rights && !pool && !goalie) {
    const position = positionSummary(l, p);
    facts.push(["Positions", position.listed]);
    if (position.progress) facts.push(["Training", position.progress]);
  }
  if (p.estimatedRating) facts.push(["Starting ratings", "Estimated from age and roster role"]);
  if (p.contract?.openingHit !== undefined)
    facts.push([
      "Real contract",
      p.contract.openingHit === 0
        ? "Simulated contract"
        : "PuckPedia $" +
          p.contract.openingHit.toLocaleString("en-US") +
          (p.contract.salary !== p.contract.openingHit ? " · adjusted in game" : ""),
    ]);
  if (p.home && l.clubs.some((c) => c.id === p.home))
    facts.push(["Home club", clubName(clubOf(l, p.home))]);
  const won = pool ? [] : awardsOf(l, p.id, 99);
  if (won.length)
    facts.push(["Awards", won.map((a) => `${a.name} ${seasonLabel(a.year)}`).join(", ")]);
  const v = leagueValues(l).values.get(p.id);
  if (v) {
    const { perWin } = leagueValues(l);
    facts.push([
      "Value this season",
      `${(Math.round(v.war * 10) / 10 || 0).toFixed(1)} wins above replacement, ± ${(v.error / perWin).toFixed(1)}`,
    ]);
  }
  if (p.promise && mine)
    facts.splice(1, 0, [
      "You promised",
      `${promiseText(p, p.promise.kind)}, ${seasonLabel(p.promise.season)}. ${promiseState(p, p.promise)}`,
    ]);
  else if (p.contract?.next?.promise && mine)
    facts.splice(1, 0, [
      "You promised",
      `${promiseText(p, p.contract.next.promise)}, from the next deal`,
    ]);
  if (!pool && p.status !== "retired") {
    const agent = agentFor(l, p);
    facts.push([
      "Agent",
      `${agent.name}, ${agent.style.toLowerCase()}. View of you: ${viewOf(l, agent).word.toLowerCase()}`,
    ]);
  }
  const job = p.status === "retired" && staffJob(l, p);
  if (job)
    facts.unshift([
      "Works as",
      `${job.role}, ${job.clubId ? clubName(clubOf(l, job.clubId)) : "looking for a club"}`,
    ]);
  const letter = letterOf(l, p);
  if (letter)
    facts.unshift([
      letter === "C" ? "Captain" : "Alternate captain",
      `${!mine || rights ? "Named by club" : leadership(l, p).word + " leader"}${letter === "C" && club?.leaders?.since ? `, since ${shortDate(club.leaders.since)} ${club.leaders.since.slice(0, 4)}` : ""}`,
    ]);
  const rumor = rumorOf(l, p);
  if (rumor && !p.request)
    facts.unshift([
      "Rumor",
      `${rumor.kind === "shopped" ? "The club takes calls, insiders say" : `The player ${rumor.why}, insiders say`}, ${shortDate(rumor.date)}`,
    ]);
  if (p.request)
    facts.unshift(["Trade request", `${p.request.reason}, ${shortDate(p.request.date)}`]);
  if (p.contract?.retained?.length)
    facts.push([
      "Cap hit",
      `${money(hit(p))}. ${p.contract.retained.map((r) => `${clubOf(l, r.clubId).short} pay ${money(r.amount)}`).join(", ")}`,
    ]);
  if (!healthy(l, p)) facts.unshift(["Injury", `${p.injury!.description}, back ${backText(l, p)}`]);
  if (p.suspension)
    facts.unshift([
      "Suspension",
      `${p.suspension.reason}, ${p.suspension.games} game${p.suspension.games > 1 ? "s" : ""} left`,
    ]);
  const chart =
    rights || pool ? [] : [...p.growth, { season: l.season + 0.5, overall: overall(p) }];
  const [projectedLow, projectedHigh] = peak ?? [0, 0],
    open = !pool && !rights && projectedHigh > overall(p),
    expected = pool || rights ? [] : peakYears(l, p);
  const low = Math.min(...chart.map((g) => g.overall)) - 3,
    high =
      Math.max(
        ...chart.map((g) => g.overall),
        ...expected.map((e) => e.range[1]),
        open ? projectedHigh : 0,
      ) + 2;
  const plotWidth = Math.max(260, (chart.length - 1) * 64);
  const x = (i: number) => 30 + (i / Math.max(1, chart.length - 1)) * plotWidth,
    y = (v: number) => 110 - ((v - low) / (high - low)) * 95;
  return (
    <main className="work fx-page fx-playerpage">
      <div className="fx-actions">
        <button data-player-back onClick={back}>
          Back
        </button>
        {working && (
          <>
            <button disabled={!before} onClick={(e) => switchPlayer(before!.id, e.detail)}>
              Previous extension
            </button>
            <button
              className={!eligible.has(p.id) ? "primary" : undefined}
              disabled={!after}
              onClick={(e) => switchPlayer(after!.id, e.detail)}
            >
              {after ? `Next unreviewed: ${after.name}` : "No more unreviewed players ahead"}
            </button>
            <span className="fx-muted">{eligible.size} left to sign</span>
          </>
        )}
        {l.realCompetitions && <CareerWatch l={l} p={p} />}
        {p.clubId && ["club", "minors", "rights"].includes(p.status) && (
          <button onClick={() => propose(p.id)}>
            {mine ? "Offer in a trade" : "Propose a trade"}
          </button>
        )}
        {mine && p.contract && (
          <button
            onClick={() => {
              if (act((n) => toggleBlock(n, p.id))) markExtensionReviewed(p.id);
            }}
          >
            {l.block.includes(p.id) ? "Take off the trade block" : "Put on the trade block"}
          </button>
        )}
        {mine && p.status === "minors" && (
          <>
            <button onClick={() => act((n) => callUp(n, p.id), `${p.name} recalled to the NHL.`)}>
              Recall to NHL
            </button>
            <button
              onClick={() => {
                openPage("Roster", "Players", "AHL");
                keep(recallKey, p.id);
              }}
            >
              Ask staff about a recall
            </button>
          </>
        )}
        {mine && p.status === "club" && <SendDown l={l} p={p} />}
        {mine && p.contract && (
          <button onClick={() => act((n) => toggleKeep(n, p.id))}>
            {l.assistant?.keep.includes(p.id)
              ? "Allow assistant AHL assignment"
              : "Block assistant AHL assignment"}
          </button>
        )}
        {mine && p.status === "rights" && (
          <Sure
            ask={`Give up your rights to ${p.name}?`}
            yes="Give them up"
            run={() =>
              act((o) => {
                const n = structuredClone(o);
                release(n.players[p.id]);
                return n;
              }, `You no longer hold the rights to ${p.name}.`)
            }
          >
            Renounce rights
          </Sure>
        )}
        <Tabs
          label="Player"
          list={[
            ...(pool
              ? views.slice(0, 1)
              : rights
                ? views.slice(0, 2)
                : signed
                  ? views
                  : views.slice(0, 3)),
            ...(eligibleReport ? ["Development" as const] : []),
            "Transactions" as const,
          ]}
          value={view}
          onChange={show}
        />
      </div>
      <header className="fx-card" style={{ "--spot": badge?.field ?? "#34343a" } as CSSProperties}>
        <div className="fx-card-hero">
          {badge && <Crest club={badge} size={420} />}
          <div className="fx-card-art">
            <Portrait l={l} p={p} size={230} />
            {photo && (
              <Jersey
                name={p.name}
                number={p.number}
                field={team?.field ?? "#3a3a40"}
                trim={team?.trim ?? "#a8a8b0"}
              />
            )}
          </div>
          <div className="fx-card-name">
            <p>
              {badge && (
                <button
                  className="fx-name"
                  onClick={() =>
                    openClub(badge.id, team && (p.status === "minors" || p.ahlDeal) ? "AHL" : "NHL")
                  }
                >
                  {p.status === "rights" && "Rights: "}
                  {(badge.city + " " + badge.nickname).trim()}
                </button>
              )}
              <span>{[p.position, p.alternate].filter(Boolean).join(" / ")}</span>
              {club && <span>#{p.number}</span>}
              {where && <span>{where}</span>}
              {!healthy(l, p) && <em>Injured</em>}
              {p.suspension && <em>Suspended</em>}
              {p.request && <em>Wants a trade</em>}
            </p>
            <h1>{p.name}</h1>
            <dl>
              {bio.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          {rights ? (
            <Ring value={0} text={now} label="Estimate" />
          ) : (
            <Ring
              label={pool ? "Estimate" : "Overall"}
              value={seen ? (seen.now[0] + seen.now[1]) / 2 : pool ? 0 : overall(p)}
              text={now}
            />
          )}
        </div>
        <dl className="fx-card-facts">
          {strip.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {p.collegePath &&
          (location?.league === "NCAA" || location?.league === "NCAA D3") &&
          !p.worldOrigin && (
            <p>
              {location.team} · NCAA Division {location.league === "NCAA D3" ? "III" : "I"} ·
              Enrolled {p.collegePath.entered} · Fictional recruit
            </p>
          )}
        {review && (
          <p className="fx-muted" data-college-history>
            NCAA D1 scouting · {review.last} · {review.visits}/3 visits ·{" "}
            {!review.completed
              ? "Incomplete review"
              : review.collegeModel
                ? "Low confidence"
                : "Review complete"}
            {review.author && " · " + review.author}
            {review.summary && " · " + review.summary}
          </p>
        )}
        {collegeLine && <p className="fx-muted">{collegeLine}</p>}
        {p.worldOrigin && (
          <p className="fx-muted" data-origin>
            {p.status === "rights" && p.worldOrigin.league === "NCAA"
              ? "College team"
              : p.status === "pool"
                ? "Draft prospect"
                : "Recruited from"}{" "}
            {location?.team ?? p.worldOrigin.team} · {location?.league ?? p.worldOrigin.league} ·{" "}
            {p.status === "pool" ? l.date : p.worldOrigin.date} ·
            {p.status === "rights" && p.worldOrigin.league === "NCAA"
              ? "Unsigned prospect"
              : p.status === "pool"
                ? "Unsigned prospect"
                : "Simulated release"}{" "}
            {p.worldOrigin.line && (
              <>
                {" "}
                · {p.worldOrigin.line.gp} GP ·{" "}
                {p.position === "G"
                  ? (p.worldOrigin.line.sa ?? 0) + " shots faced"
                  : p.worldOrigin.line.g + p.worldOrigin.line.a + " points"}
              </>
            )}
          </p>
        )}
        {drafted && (
          <p className="fx-muted" title={longDate(drafted[0])}>
            On draft day our scouts saw a peak of {span([drafted[1], drafted[2]])},{" "}
            {drafted[3].toLowerCase()} confidence.
          </p>
        )}
      </header>
      <Grid
        rows={
          pool || view !== "Overview"
            ? "minmax(0,1fr)"
            : juniorOnly
              ? "minmax(0,1fr) min(13rem, 38%)"
              : "minmax(0,1fr) 8.1rem"
        }
        className={pool || view !== "Overview" ? "fx-onerow" : ""}
        cols={offers && showBio ? "minmax(0,1fr) minmax(18rem,26%)" : undefined}
      >
        {offers && showBio && (
          <Panel label="Contract negotiations" className="fx-offerbox">
            <Talks key={p.id + p.contract?.years} l={l} p={p} />
            <PlayerPlan key={p.id} l={l} p={p} />
          </Panel>
        )}
        {view === "Transactions" && <PlayerTransactions l={l} p={p} />}
        {view === "Development" && <DevelopmentReport l={l} p={p} />}
        {view === "Abilities" && (
          <Panel title="Abilities" className="fx-abilitybox">
            {p.abilities?.length ? (
              <ul className="fx-player-abilities" aria-label="Player abilities">
                {p.abilities.map(({ key, tier }) => (
                  <li key={key}>
                    <div>
                      <strong>{abilities[key].name}</strong>
                      <span data-tier={tier}>{tierNames[tier]}</span>
                    </div>
                    <p>{abilities[key].about}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No abilities listed.</Empty>
            )}
          </Panel>
        )}
        {showBio && (
          <div
            className={
              view === "Overview" && !pool
                ? "fx-grid fx-about"
                : pool
                  ? "fx-grid fx-flowcols fx-besides"
                  : "fx-grid fx-flowcols"
            }
          >
            {view === "Overview" && facts.length > 0 && (
              <Panel title="Details">
                <dl className="fx-facts">
                  {facts.map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
                {!pool && <PlayerEvidence l={l} p={p} />}
              </Panel>
            )}
            {view === "Overview" && (
              <Panel
                title={pool ? "Prospect profile and scouted peers" : "Ratings"}
                className={pool ? undefined : goalie ? undefined : "fx-ratingbox fx-double"}
              >
                {rights ? (
                  rights.label === "?" && !rights.date && p.status === "rights" ? (
                    <Empty>No scouting report.</Empty>
                  ) : (
                    <AttributeEstimates l={l} p={p} />
                  )
                ) : pool ? (
                  <>
                    {!seen && (
                      <p className="fx-muted">
                        No dated scouting report.{" "}
                        <button className="fx-name" onClick={() => openPage("Draft", "Scouts")}>
                          Scout assignments
                        </button>
                      </p>
                    )}
                    <PlayerEvidence l={l} p={p} />
                    <ProfilePeers l={l} p={p} />
                  </>
                ) : (
                  <div className="fx-ratings">
                    {!goalie && <Radar p={p} />}
                    <Skills p={p} />
                  </div>
                )}
              </Panel>
            )}
            {view === "Personality" && !mine && (
              <Panel title="Morale">
                <p>Club assessments are private.</p>
              </Panel>
            )}{" "}
            {view === "Personality" && mine && (
              <Panel title="Morale">
                <p>
                  <strong>{moodText(moraleOf(p))}</strong>, {moraleOf(p)} of 100, heading for{" "}
                  {moraleGoal(mood)}. It changes every Monday.
                </p>
                <Points rows={mood.map((r) => [r.label, r.by, (r.by > 0 ? "+" : "") + r.by])} />
                {mood.map(
                  (r) =>
                    r.note && (
                      <p key={r.label} className="fx-muted">
                        {r.note}
                      </p>
                    ),
                )}
                {mine && mood.some((r) => r.help) && (
                  <p className="fx-muted">
                    What helps: {[...new Set(mood.flatMap((r) => r.help ?? []))].join(" ")}
                  </p>
                )}
              </Panel>
            )}
            {view === "Personality" && mine && close.length > 0 && (
              <Panel title="Closest teammates">
                <ul className="fx-close">
                  {close.map((f) => (
                    <li key={f.id}>
                      <Person l={l} id={f.id} />
                      <span className="fx-muted">{f.why.join(", ")}</span>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
            {view === "Personality" && l.config.commissioner && p.contract && (
              <Panel label="Clause">
                <ClauseEditor key={p.id + JSON.stringify(p.contract.clause)} l={l} p={p} />
              </Panel>
            )}
            {pool && <WorldProgress l={l} p={p} />}
          </div>
        )}
        {!pool && (view === "Overview" || view === "Statistics") && (
          <div className="fx-grid fx-flowcols fx-numbers">
            {!rights && view === "Statistics" && (
              <Panel title="Development" className="fx-devbox">
                <svg
                  viewBox={`0 -24 ${plotWidth + 60} 158`}
                  style={{ minWidth: plotWidth + 60 }}
                  className="fx-development"
                  role="img"
                  aria-label={
                    "Overall by season: " +
                    chart
                      .map(
                        (g, i) =>
                          (i === chart.length - 1 ? "Now" : seasonLabel(g.season)) +
                          " " +
                          g.overall,
                      )
                      .join(", ") +
                    (open ? ". Projected peak " + ceiling : "")
                  }
                >
                  {expected.map((e) => {
                    const i = chart.findIndex((g) => g.season === e.season);
                    return (
                      i >= 0 && (
                        <rect
                          key={e.season}
                          x={x(i) - 6}
                          width="12"
                          y={y(e.range[1])}
                          height={Math.max(1, y(e.range[0]) - y(e.range[1]))}
                          fill="#ffffff2e"
                        >
                          <title>
                            {[`Expected ${span(e.range)} at camp ${e.season}`, ...e.notes].join(
                              ", ",
                            )}
                          </title>
                        </rect>
                      )
                    );
                  })}
                  {open && (
                    <>
                      <rect
                        x={expected.length ? plotWidth + 24 : 30}
                        width={expected.length ? 12 : plotWidth}
                        y={y(projectedHigh)}
                        height={Math.max(1, y(projectedLow) - y(projectedHigh))}
                        fill="#ffffff1f"
                      />
                      <text x={plotWidth + 30} y={-6} textAnchor="end" fontSize="9" fill="#b0b0b4">
                        Projected peak {ceiling}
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
              </Panel>
            )}
            {!rights && view === "Statistics" && (l.scouting.peaks?.[p.id] || drafted) && (
              <Panel title="Staff estimates" className="fx-peakbox">
                <PeakList l={l} p={p} />
              </Panel>
            )}
            {!juniorOnly && (
              <Panel
                title="Statistics"
                className="fx-double"
                more={
                  view === "Overview" &&
                  lines.length + totals.length > 1 && (
                    <button onClick={() => show("Statistics")}>Every season</button>
                  )
                }
              >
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
                        {(view === "Overview" ? lines.slice(0, 1) : lines).map(({ s, farm }) => {
                          const key = p.id + "/" + s.season + String(s.playoffs) + farm;
                          const club = (id: string) =>
                            clubOf(farm ? affiliateView(l) : l, id)?.short;
                          const parts = s.stints ?? [];
                          const prior = s.gp - parts.reduce((n, row) => n + row[3], 0);
                          const count = new Set(parts.map((row) => row[0])).size;
                          const open = expandedLine === key;
                          return (
                            <Fragment key={key}>
                              <tr>
                                <td>
                                  {seasonLabel(s.season)}
                                  {s.playoffs && " playoffs"}
                                  {farm && " AHL"}
                                </td>
                                <td data-text>
                                  {parts.length ? (
                                    <button
                                      type="button"
                                      className="link"
                                      aria-expanded={open}
                                      title="Games played by club"
                                      onClick={() => expandLine(open ? "" : key)}
                                    >
                                      {prior
                                        ? "Partial"
                                        : count > 1
                                          ? count + " clubs"
                                          : club(s.clubId)}{" "}
                                      {open ? "−" : "+"}
                                    </button>
                                  ) : (
                                    club(s.clubId)
                                  )}
                                </td>
                                <td>{s.gp}</td>
                                {cells(s)}
                              </tr>
                              {open && (
                                <tr>
                                  <td colSpan={goalie ? 10 : 13} data-text>
                                    {prior > 0 && (
                                      <div>{prior} earlier GP · Club breakdown unavailable</div>
                                    )}
                                    {parts.map(([id, first, last, gp, toi, g, a, sa, ga], i) => (
                                      <div key={i}>
                                        <strong>{club(id)}</strong> · {first}
                                        {last !== first ? " to " + last : ""} · {gp} GP ·{" "}
                                        {goalie
                                          ? sa + " SA · " + ga + " GA"
                                          : g + " G · " + a + " A"}{" "}
                                        · {clock(toi / gp)} TOI/G
                                      </div>
                                    ))}
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          );
                        })}
                        {(view === "Overview" && lines.length ? [] : totals).map(([label, t]) => (
                          <tr key={label}>
                            <td>
                              {label}, {t.seasons} season{t.seasons > 1 && "s"}{" "}
                              <span className="fx-muted">
                                {seasonLabel(t.first)}
                                {t.last > t.first && ` to ${seasonLabel(t.last)}`}
                              </span>
                            </td>
                            <td data-text>
                              {t.clubs.map((id) => clubOf(l, id)?.short).join(", ")}
                            </td>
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
              </Panel>
            )}
            {(view === "Statistics" || !lines.length) && <WorldProgress l={l} p={p} />}
          </div>
        )}
      </Grid>
    </main>
  );
}
