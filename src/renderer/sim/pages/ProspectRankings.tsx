import { Star } from "lucide-react";
import { useMemo } from "react";
import { ageOf, shortDate } from "../franchise/core.mts";
import { draftYear, prospectDraftYear } from "../franchise/draftEligibility.mts";
import { spotNames, spotOf } from "../franchise/draftRoom.mts";
import { byWord, type Kit } from "../franchise/filters.mts";
import { findLeague } from "../franchise/hockeyWorld.mts";
import { prospectBoard } from "../franchise/prospectBoard.mts";
import {
  publicCoverage,
  selectProspectRanks,
  type ProspectRank,
  type ProspectRankView,
} from "../franchise/prospectRanks.mts";
import { shortlist } from "../franchise/scouting.mts";
import type { League, Player } from "../franchise/types.mts";
import { FilterBar, NoneLeft, useFilter } from "../ui/Filters";
import { Face, Flag, Pick } from "../ui/parts";
import { filterKey, keep, openPage, openPlayer, use, useFranchise } from "../ui/store";
import { Table, type Col } from "../ui/Table";
import { useCatalogue, visitLeague, visitTeam } from "../ui/world";
import "./ProspectRankings.css";

/*
 * The rankings of one draft class. Every rank comes from the read-only feed, which only knows dated
 * reports and public results. A row carries the player under another name than `p`, so the table does
 * not put a card beside it: that card estimates players nobody has reported on.
 */
type Ranked = { r: ProspectRank; who: Player; mine: boolean };

const views: [ProspectRankView, string][] = [
  ["org-top-100", "Own Scouts Top 100"],
  ["public-top-100", "Public Consensus Top 100"],
  ["all-eligible", "All Eligible"],
];
const viewKey = "Rankings view",
  classKey = "Rankings class",
  scope = "Rankings";
/** The next draft and the classes after it that the feed knows */
export const classYears = (l: League) => {
  const first = draftYear(l);
  return Array.from({ length: Math.max(1, l.season + 4 - first) }, (_, i) => String(first + i));
};

/** Watched prospects of later drafts. The prospect watchlist only ranks the next class. */
export function LaterWatched({ l }: { l: League }) {
  const counts = new Map<string, number>();
  for (const id of l.scouting.list) {
    const p = l.players[id];
    const year = p?.status === "pool" && prospectDraftYear(l, p);
    if (year) counts.set(String(year), (counts.get(String(year)) ?? 0) + 1);
  }
  const later = classYears(l).filter((y) => Number(y) > draftYear(l) && counts.has(y));
  if (!later.length) return null;
  return (
    <div className="fx-actions" role="group" aria-label="Watched in later drafts">
      <span className="fx-muted">Also watching</span>
      {later.map((y) => (
        <button
          key={y}
          onClick={() => {
            openPage("Draft", "Rankings");
            keep(viewKey, "all-eligible");
            keep(classKey, y);
            keep(filterKey + scope, JSON.stringify({ mine: "yes" }));
          }}
        >
          {y} draft ({counts.get(y)})
        </button>
      ))}
    </div>
  );
}

export function ProspectRankings({ l }: { l: League }) {
  const years = classYears(l);
  const savedView = useFranchise((s) => s.tab[viewKey]),
    savedYear = useFranchise((s) => s.tab[classKey]);
  const view = views.find(([v]) => v === savedView)?.[0] ?? "org-top-100",
    year = savedYear && years.includes(savedYear) ? savedYear : years[0];
  const catalogue = useCatalogue(l);
  const ranks = useMemo(() => prospectBoard(l, Number(year)), [l, year]);
  const coverage = useMemo(() => publicCoverage(ranks, Number(year)), [ranks, year]);
  const list = useMemo(() => {
    const own = new Set(l.scouting.list);
    return selectProspectRanks(ranks, Number(year), view).map((r): Ranked => ({
      r,
      who: l.players[r.id],
      mine: own.has(r.id),
    }));
  }, [l, ranks, year, view]);
  const reported = ranks.filter((r) => r.orgRank !== null).length;
  const story = l.prospectSpotlight;
  const star =
    story && story.asOf <= l.date && String(story.draftYear) === year
      ? ranks.find((r) => r.id === story.playerId && !l.players[r.id].real)
      : undefined;

  const kit: Kit<Ranked> = {
    search: (x) => x.r.name,
    facets: [
      {
        key: "position",
        label: "Position",
        any: "All positions",
        choices: (Object.keys(spotNames) as (keyof typeof spotNames)[]).map((s) => ({
          id: s,
          name: spotNames[s],
          fits: (x) => spotOf(x.who) === s,
        })),
      },
      byWord("league", "League", "All leagues", list, (x) => x.r.league ?? "Not listed"),
      byWord("nation", "Nation", "All nations", list, (x) => x.who.nation),
    ],
    quick: [
      {
        key: "mine",
        name: "Prospect Watchlist",
        title: "Show only the prospects you watch",
        fits: (x) => x.mine,
      },
    ],
  };
  const f = useFilter(scope, list, kit);

  const scouts: Col<Ranked> = {
    key: "org",
    label: "Scouts",
    title: "The rank from your own scouts' dated reports",
    value: (x) => x.r.orgRank && -x.r.orgRank,
    show: (x) => x.r.orgRank ?? <span className="fx-muted">Unranked</span>,
  };
  const consensus: Col<Ranked> = {
    key: "public",
    label: "Public",
    title: "The public rank, from results against comparable players",
    value: (x) => x.r.publicRank && -x.r.publicRank,
    show: (x) => x.r.publicRank ?? <span className="fx-muted">Unranked</span>,
  };
  const cols: Col<Ranked>[] = [
    ...(view === "public-top-100" ? [consensus, scouts] : [scouts, consensus]),
    // Only once the feed can say it
    ...(list.some((x) => x.r.rankMovement !== null)
      ? [
          {
            key: "move",
            label: "Change",
            title: "Places up or down since the ranking before",
            value: (x: Ranked) => x.r.rankMovement,
          },
        ]
      : []),
    {
      key: "name",
      label: "Player",
      text: true,
      value: (x) => x.r.name,
      show: (x) => (
        <>
          <button className="fx-name" onClick={() => openPlayer(x.r.id)}>
            <Face p={x.who} size={40} />
            <Flag nation={x.who.nation} size={22} />
            {x.r.name}
          </button>
          {x.r === star && <Star size={14} role="img" aria-label="Prospect Watch" />}
        </>
      ),
    },
    { key: "pos", label: "Pos", text: true, value: (x) => x.r.position },
    { key: "age", label: "Age", value: (x) => ageOf(l, x.who) },
    {
      key: "league",
      label: "League",
      text: true,
      value: (x) => x.r.league,
      show: ({ r }) => {
        const entry = findLeague(catalogue, r.league ?? undefined);
        return !r.league ? (
          <span className="fx-muted">Not listed</span>
        ) : entry ? (
          <button className="fx-name" title={r.league} onClick={() => visitLeague(entry)}>
            {r.league}
          </button>
        ) : (
          <span title={r.league}>{r.league}</span>
        );
      },
    },
    {
      key: "team",
      label: "Team",
      text: true,
      value: (x) => x.r.team,
      show: ({ r }) => {
        const entry = findLeague(catalogue, r.league ?? undefined),
          team = entry?.teams.find((t) => t.name === r.team);
        return !r.team ? (
          <span className="fx-muted">Not listed</span>
        ) : entry && team ? (
          <button className="fx-name" title={r.team} onClick={() => visitTeam(entry, team)}>
            {r.team}
          </button>
        ) : (
          <span title={r.team}>{r.team}</span>
        );
      },
    },
    { key: "year", label: "Draft", value: (x) => x.r.year },
    {
      key: "confidence",
      label: "Confidence",
      title: "How sure your scouts are of their report",
      value: (x) => x.r.confidence && { Low: 1, Moderate: 2, High: 3 }[x.r.confidence],
      show: (x) => x.r.confidence ?? <span className="fx-muted">No report</span>,
    },
    {
      key: "seen",
      label: "Last report",
      text: true,
      value: (x) => x.r.observedOn,
      show: (x) => (x.r.observedOn ? shortDate(x.r.observedOn) : "—"),
    },
    {
      key: "list",
      label: "",
      value: () => null,
      show: (x) => (
        <button
          aria-label={
            x.mine
              ? `Remove ${x.r.name} from prospect watchlist`
              : `Watch ${x.r.name} on your prospect watchlist`
          }
          aria-pressed={x.mine}
          onClick={() => use(shortlist(l, x.r.id))}
        >
          {x.mine ? "Watching" : "Watch"}
        </button>
      ),
    },
  ];

  const about =
    view === "org-top-100"
      ? `Your scouts have reports on ${reported} of ${coverage.eligible} eligible prospects.`
      : view === "public-top-100"
        ? coverage.covered
          ? `${coverage.source === "ncaa-d1-snapshot" ? "NCAA Division I results against players of the same role and class year" : "Results against players of the same league, role and age"}${coverage.asOf ? `, to ${shortDate(coverage.asOf)}` : ""}. ${coverage.covered} of ${coverage.eligible} ranked.`
          : "Results against players of the same league, role and age."
        : "In your scouts' order. Players without a report come last, in no order.";
  const nobody =
    view === "org-top-100" && coverage.eligible ? (
      <>
        Your scouts have no dated reports on the {year} class yet.{" "}
        <button onClick={() => keep(viewKey, "all-eligible")}>Show All Eligible</button>
      </>
    ) : view === "public-top-100" && coverage.eligible ? (
      <>
        No public ranking of the {year} class yet. It needs enough games against comparable players.{" "}
        <button onClick={() => keep(viewKey, "all-eligible")}>Show All Eligible</button>
      </>
    ) : (
      `No player is confirmed eligible for the ${year} draft yet.`
    );
  return (
    <div className="fx-fill">
      <div className="fx-actions">
        <span className="fx-actions" role="group" aria-label="Ranking">
          {views.map(([v, name]) => (
            <button
              key={v}
              className="fx-quick"
              aria-pressed={v === view}
              onClick={() => keep(viewKey, v)}
            >
              {name}
            </button>
          ))}
        </span>
        <Pick label="Draft class" value={year} list={years} onChange={(y) => keep(classKey, y)} />
        <span className="fx-muted">{about}</span>
      </div>
      {star && story && (
        <p className="fx-muted" data-prospect-watch>
          <b>Prospect Watch:</b>{" "}
          <button className="fx-name" onClick={() => openPlayer(star.id)}>
            {star.name}
          </button>{" "}
          was No. {story.publicRank} in public production on {shortDate(story.through)}.{" "}
          {story.evidence[1].points} points in {story.evidence[1].games} games. Results only, not a
          scouting report or a promise.
        </p>
      )}
      <FilterBar of={f} what={["prospect", "prospects"]} hint="Find a prospect" />
      <Table
        // Each view opens in its own order.
        key={view}
        label="Prospect rankings"
        rows={f.rows}
        id={(x) => x.r.id}
        sort={{ key: view === "public-top-100" ? "public" : "org", dir: -1 }}
        cols={cols}
        filter={[view, year, f.mark].join(" ")}
        onSelectRow={(x) => openPlayer(x.r.id)}
        empty={<NoneLeft of={f} empty={nobody} />}
      />
    </div>
  );
}
