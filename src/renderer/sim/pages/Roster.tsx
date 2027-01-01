import { useMemo, useState } from "react";
import { byVisibleOverall, viewerKnowledge } from "../franchise/viewerKnowledge.mts";
import { isTryout, mainOf } from "../franchise/affiliate.mts";
import { ageOf, dollars, clubName, clubOf, healthy, overall, roster } from "../franchise/core.mts";
import { abilities, tierNames } from "../franchise/abilities.mts";
import { GOALIE_KNOWN, goalieKind, JUDGED, kinds, outlooks, trend } from "../franchise/growth.mts";
import { projections } from "../franchise/projections.mts";
import { moraleOf } from "../franchise/morale.mts";
import {
  affiliatePayroll,
  ahlQuote,
  signAffiliate,
  callUp,
  needsWaivers,
  payroll,
} from "../franchise/market.mts";
import { RecallAdvice, recallKey } from "./RecallAdvice";
import { RosterPlan } from "./RosterPlan";
import { coaching } from "../franchise/season.mts";
import { focuses, type Focus, type League, type Player } from "../franchise/types.mts";
import { basicCols, goalieCols, nameCol, potentialCol, skaterCols } from "../ui/bits";
import { Top } from "../ui/Layout";
import { SendDown } from "../ui/SendDown";
import { Injuries } from "../ui/Medical";
import { PeakTable } from "../ui/Peaks";
import { Plans } from "../ui/Plans";
import { Pick, Rating, Tabs } from "../ui/parts";
import {
  byAge,
  byContract,
  byPlace,
  byPosition,
  unhappy,
  type Kit,
} from "../franchise/filters.mts";
import { FilterBar, FilterTable, nameOfRow, NoneLeft, useFilter } from "../ui/Filters";
import { atPosition } from "../franchise/positions.mts";
import { heightText, sizeOf } from "../franchise/size.mts";
import { act, openPlayer, keep, useFranchise, useTab } from "../ui/store";
import { Table, type Col } from "../ui/Table";

import { tabsOf } from "../ui/pages.mts";
const tabs = tabsOf.Roster;
export function Roster({ l: shown }: { l: League }) {
  // Contracts, waivers and call-ups are rules of the career, so only the choice of players changes.
  const l = mainOf(shown),
    farm = !!shown.level;
  const [tab, setTab] = useTab("Roster", tabs);
  const [asking, setAsking] = useState(false);
  const own = useMemo(
    () =>
      farm
        ? Object.values(l.players).filter(
            (p) => p.ahlDeal?.clubId === l.user || (p.clubId === l.user && p.status === "minors"),
          )
        : roster(l, l.user),
    [l, farm],
  );
  const book = affiliatePayroll(l);
  const [hiring, setHiring] = useState(false);
  const fill = roster(shown, l.user).filter((p) => isTryout(p.id)).length;
  // Players out for a week or more do not count against the limit. Home leaves them out too.
  const { count } = payroll(l, l.user);
  return (
    <main className="work fx-page">
      <Top
        title="Roster"
        note={
          farm
            ? `${clubName(clubOf(shown, l.user))}, ${own.length} players${fill ? ` and ${fill} on tryouts to fill the lineup` : ""}`
            : `${count} of ${l.config.roster} players${own.length > count ? `, ${own.length - count} more hurt or on waivers` : ""}`
        }
        tabs={<Tabs label="Roster" list={tabs} value={tab} onChange={setTab} />}
      >
        {farm && (
          <button aria-expanded={hiring} onClick={() => setHiring(!hiring)}>
            AHL contracts ({book.contracts})
          </button>
        )}
        {!farm && (
          <button aria-expanded={asking} onClick={() => setAsking(!asking)}>
            Ask the assistant
          </button>
        )}
      </Top>
      {farm && hiring && <AffiliateContracts l={l} book={book} />}
      {asking && !farm && <RosterPlan l={l} close={() => setAsking(false)} />}
      {tab === "Players" && <Players l={l} list={own} minors={farm} />}
      {tab === "Development" && <Development l={l} minors={farm} />}
      {tab === "Injuries" && <Injuries l={shown} />}
    </main>
  );
}
function AffiliateContracts({ l, book }: { l: League; book: ReturnType<typeof affiliatePayroll> }) {
  const choices = Object.values(l.players)
    .filter((p) => ahlQuote(l, p))
    .sort((a, b) => byVisibleOverall(l, a, b));
  const [selected, select] = useState("");
  const player = choices.find((p) => p.id === selected) ?? choices[0];
  return (
    <section className="fx-talks">
      <h2>AHL standard contracts</h2>
      <p>
        {book.loans} NHL assignments · {book.contracts} AHL only · {dollars(book.pay)} disclosed
        annual pay{book.undisclosed > 0 && " · " + book.undisclosed + " undisclosed"} · {book.open}{" "}
        open depth spots
      </p>
      <p>
        An AHL deal uses affiliate payroll. It grants no NHL rights or recall. Use NHL offer to
        negotiate a separate contract.
      </p>
      {book.open && player ? (
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <select
            aria-label="AHL candidate"
            value={player.id}
            onChange={(e) => select(e.target.value)}
          >
            {choices.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.position} · {ageOf(l, p)} yrs · Est. OVR{" "}
                {viewerKnowledge(l, p)?.label ?? "?"}
              </option>
            ))}
          </select>
          <button
            className="primary"
            onClick={() =>
              act((x) => signAffiliate(x, player.id), player.name + " signed an AHL contract.")
            }
          >
            Sign AHL SPC · {dollars(ahlQuote(l, player)!)} for the season
          </button>
        </div>
      ) : (
        <p>
          {book.open
            ? "No eligible depth players available."
            : "Affiliate depth target reached. NHL assignments remain available."}
        </p>
      )}
    </section>
  );
}
const columns = ["Skaters", "Goalies", "Ratings"] as const;
function Players({ l, list, minors }: { l: League; list: Player[]; minors?: boolean }) {
  const scope = minors ? "Affiliate" : "Roster";
  const view = "Columns:" + scope;
  const saved = useFranchise((s) => s.tab[view]);
  const kind = columns.find((k) => k === saved) ?? "Skaters";
  type Row = { p: Player; s: League["stats"][string] | undefined };
  const rows: Row[] = list.map((p) => ({
    p,
    s: (minors ? l.affiliate?.stats : l.stats)?.[p.id],
  }));
  const move: Col<Row> = {
    key: "move",
    label: minors ? "To NHL" : "To AHL",
    still: true,
    value: () => null,
    show: ({ p }) =>
      p.ahlDeal ? (
        <button
          title="AHL contract. Requires a new NHL deal before recall."
          onClick={() => openPlayer(p.id)}
        >
          NHL offer
        </button>
      ) : minors ? (
        <span className="fx-recall">
          <button aria-label={`Ask staff about ${p.name}`} onClick={() => keep(recallKey, p.id)}>
            Ask
          </button>
          <button onClick={() => act((x) => callUp(x, p.id), `${p.name} recalled to the NHL.`)}>
            Recall<span className="sr-only"> to NHL</span>
          </button>
        </span>
      ) : (
        <SendDown l={l} p={p} compact />
      ),
  };
  const ratings: Col<Row>[] = (
    [
      "skating",
      "shooting",
      "passing",
      "puck",
      "defence",
      "physical",
      "faceoffs",
      "goaltending",
    ] as const
  ).map((k) => ({
    key: k,
    label: {
      skating: "SKA",
      shooting: "SHO",
      passing: "PAS",
      puck: "PUC",
      defence: "DEF",
      physical: "PHY",
      faceoffs: "FO",
      goaltending: "GOA",
    }[k],
    title: k,
    value: (r) => r.p.ratings[k],
    show: (r) => <Rating v={r.p.ratings[k]} />,
  }));
  const about = (p: Player) => (sizeOf(l, p).estimated ? "~" : "");
  const size: Col<Row>[] = [
    {
      key: "height",
      label: "HT",
      title: "Height. ~ means estimated",
      value: (r) => sizeOf(l, r.p).height,
      show: (r) => about(r.p) + heightText(sizeOf(l, r.p).height),
    },
    {
      key: "weight",
      label: "WT",
      title: "Weight in pounds. ~ means estimated",
      value: (r) => sizeOf(l, r.p).weight,
      show: (r) => about(r.p) + sizeOf(l, r.p).weight,
    },
  ];
  const listed = rows.filter(
    (r) => kind === "Ratings" || (r.p.position === "G") === (kind === "Goalies"),
  );
  const kit: Kit<Row> = {
    search: nameOfRow,
    facets: [
      // Goalies have one position.
      ...(kind === "Goalies" ? [] : [byPosition<Row>(kind === "Skaters" ? "skaters" : "all")]),
      byAge(l),
      byContract(),
    ],
    quick: [
      unhappy(),
      {
        key: "waivers",
        name: "No waivers",
        title: "Can go to the affiliate and back without another club claiming them",
        fits: (r) => !r.p.ahlDeal && !needsWaivers(l, r.p),
      },
      {
        key: "hurt",
        name: "Out",
        title: "Hurt and not ready to play",
        fits: (r) => !healthy(l, r.p),
      },
    ],
  };
  const f = useFilter(scope, listed, kit);
  const onlyGoalies = f.rows.length > 0 && f.rows.every((r) => r.p.position === "G");
  const asked = useFranchise((s) => (minors ? s.tab[recallKey] : ""));
  return (
    <div className="fx-fill">
      {list.some((p) => p.id === asked) && <RecallAdvice l={l} id={asked} />}
      <FilterBar of={f}>
        <Tabs
          label="Player columns"
          list={columns}
          value={kind}
          onChange={(next) => keep(view, next)}
        />
      </FilterBar>
      <Table<Row>
        key={kind}
        label="Players"
        tight
        rows={f.rows}
        filter={f.mark}
        empty={
          <NoneLeft
            of={f}
            empty={
              minors
                ? "No player under contract is with the affiliate. Players on tryouts fill the lineup."
                : "Nobody is here."
            }
          />
        }
        id={(r) => r.p.id}
        sort={{ key: "ovr", dir: -1 }}
        cols={[
          { key: "no", label: "#", value: (r: Row) => r.p.number },
          nameCol<Row>(l),
          ...basicCols<Row>(l),
          ...(kind === "Ratings"
            ? [
                // A goalie is not judged by shots or faceoffs.
                ...ratings.filter(
                  (c) => !onlyGoalies || ["goaltending", "skating", "puck"].includes(c.key),
                ),
                {
                  key: "gifts",
                  label: "Abilities",
                  text: true,
                  value: (r: Row) =>
                    r.p.abilities
                      ?.map((a) => `${abilities[a.key].name} (${tierNames[a.tier].toLowerCase()})`)
                      .join(", ") ?? "",
                },
              ]
            : [
                ...size,
                {
                  key: "mood",
                  label: "Morale",
                  title: "0 to 100",
                  value: (r: Row) => moraleOf(r.p),
                },
                // Contracts and Analytics have the rest, so a row fits beside the card.
                ...(kind === "Goalies"
                  ? goalieCols<Row>().filter((c) => !["sa", "ga", "hd"].includes(c.key))
                  : skaterCols<Row>().filter((c) => !["sp", "xg", "drawn", "pim"].includes(c.key))),
              ]),
          move,
        ].sort((a, b) => Number(b.key === "name") - Number(a.key === "name"))}
      />
    </div>
  );
}
const shows = ["This season", "History", "Plans"] as const;
function Development({ l, minors }: { l: League; minors: boolean }) {
  const [show, setShow] = useState<(typeof shows)[number]>("This season");
  const pick = <Pick label="Show" value={show} list={shows} onChange={setShow} />;
  if (show === "Plans")
    return (
      <>
        <div className="fx-actions">{pick}</div>
        <Plans l={l} />
      </>
    );
  const list = Object.values(l.players).filter(
    (p) =>
      p.clubId === l.user &&
      (minors ? p.status === "minors" : ["club", "minors", "rights"].includes(p.status)),
  );
  const kindIn = kinds(l),
    project = projections(l),
    why = outlooks(l, (p) => {
      const { learns, middle } = project(p);
      return { learns, peak: middle };
    });
  type Row = { p: Player; limited: boolean };
  if (show === "History")
    return (
      <>
        <div className="fx-actions">
          {pick}
          <span className="fx-muted">
            The potential your staff expected at each training camp. It stays as it was written, so
            you can see how it held up. Point at one for the overall and what they saw the season
            before, or open the player for the full list.
            {!l.scouting.peaks && " The first ones come at the next camp."}
          </span>
        </div>
        <PeakTable l={l} list={list} />
      </>
    );
  return (
    <>
      <div className="fx-actions">
        {pick}
        <button onClick={() => setShow("Plans")}>Position training & plans</button>
      </div>
      <p className="fx-muted">
        Players develop five times a year: January 1, March 1, the end of the season, June 20 and
        training camp, which counts most. Skater coaching {Math.round(coaching(l, l.user, false))},
        goalie coaching {Math.round(coaching(l, l.user, true))}. Focus moves a skater's growth
        toward one skill. Staff review their projections at camp. Through age {JUDGED}, point at the
        Camp column to see what may move a player's potential.
      </p>
      <FilterTable<Row>
        label="Development"
        kit={{
          search: nameOfRow,
          facets: [byPosition(), byAge(l), byPlace()],
          quick: [
            {
              key: "room",
              name: "Room to grow",
              title: "Staff expect at least 3 more overall",
              fits: (r) => !r.limited && project(r.p).middle - overall(r.p) >= 3,
            },
            {
              key: "up",
              name: "Better this season",
              title: "A higher overall than when the season began",
              fits: (r) =>
                !r.limited && !!r.p.growth.length && overall(r.p) > r.p.growth.at(-1)!.overall,
            },
          ],
        }}
        rows={list.map((p) => ({ p, limited: !!viewerKnowledge(l, p) }))}
        id={(r) => r.p.id}
        sort={{ key: "pot", dir: -1 }}
        cols={[
          nameCol(l),
          ...basicCols<Row>(l),
          potentialCol(l),
          {
            key: "gain",
            label: "Gain",
            title: "How far the middle of the projection is above the overall now",
            value: (r) =>
              r.limited ? null : Math.round(Math.max(0, project(r.p).middle - overall(r.p))),
          },
          {
            key: "camp",
            label: "Camp",
            title: `Where your staff expect potential to go at the next camp, through age ${JUDGED}.`,
            text: true,
            value: (r) => (r.limited || ageOf(l, r.p) > JUDGED ? "—" : trend(r.p, why(r.p))),
            show: (r) => {
              if (r.limited || ageOf(l, r.p) > JUDGED) return "—";
              const reasons = why(r.p);
              return (
                <span title={reasons.map((x) => x.text).join(", ") || undefined}>
                  {trend(r.p, reasons)}
                </span>
              );
            },
          },
          {
            key: "since",
            label: "Change",
            title: "Change in overall since the season began",
            value: (r) =>
              !r.limited && r.p.growth.length ? overall(r.p) - r.p.growth.at(-1)!.overall : null,
            show: (r) =>
              !r.limited && r.p.growth.length
                ? (overall(r.p) > r.p.growth.at(-1)!.overall ? "+" : "") +
                  (overall(r.p) - r.p.growth.at(-1)!.overall)
                : "—",
          },
          {
            key: "where",
            label: "Status",
            text: true,
            value: (r) =>
              ({ club: "Roster", minors: "Affiliate", rights: "Unsigned" })[r.p.status as "club"],
          },
          {
            key: "type",
            label: "Type",
            title:
              "What a skater is best at, which decides the skills that grow most. For goalies from 23 on: late, streaky or steady.",
            text: true,
            value: (r) =>
              r.limited
                ? "-"
                : (kindIn(r.p) ??
                  (r.p.position === "G" && ageOf(l, r.p) >= GOALIE_KNOWN ? goalieKind(r.p) : "—")),
          },
          {
            key: "focus",
            label: "Focus",
            text: true,
            value: (r) => r.p.focus,
            show: (r) =>
              r.p.position === "G" ? (
                "—"
              ) : (
                <select
                  aria-label={`Focus for ${r.p.name}`}
                  value={r.p.focus}
                  onChange={(e) => {
                    const focus = e.target.value as Focus;
                    act((x) => ({
                      ...x,
                      players: { ...x.players, [r.p.id]: { ...x.players[r.p.id], focus } },
                    }));
                  }}
                >
                  {focuses
                    .filter((f) => f !== "Goaltending")
                    .map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                </select>
              ),
          },
        ]}
      />
    </>
  );
}
