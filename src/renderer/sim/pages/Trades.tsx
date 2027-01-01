import { Linked } from "./Inbox";
import { transactionRows, nameIndex, peopleIn, receiptParts } from "../franchise/transactions.mts";
import { reviewTrade } from "../ui/tradeReview";
import { reviewOffer } from "../franchise/offerReview.mts";
import { offersForClub } from "../franchise/agenda.mts";
import { useLayoutEffect, useMemo, useState, useRef } from "react";
import { askToWaive, clauseStops } from "../franchise/clauses.mts";
import {
  ageOf,
  clubName,
  clubOf,
  hit,
  money,
  overall,
  roster,
  shortDate,
} from "../franchise/core.mts";
import { termChoices, termsText } from "../franchise/conditions.mts";
import {
  draftInventory,
  counter,
  dealText,
  judge,
  needsWaivers,
  payroll,
  pickLabel,
  trade,
  publicTradeBlock,
  tradeNeeds,
  displayedMarket,
  toggleBlock,
  type Fix,
  type Verdict,
} from "../franchise/market.mts";
import { rivalOf, rivalText } from "../franchise/rivals.mts";
import { tradeFitsAt } from "../franchise/tradeFit.mts";
import { TradePlayer, tradeStats } from "./TradePlayer";
import {
  viewerKnowledge,
  unsignedRights,
  visibleOverall,
  byVisibleOverall,
} from "../franchise/viewerKnowledge.mts";
import type { Deal, League, Player } from "../franchise/types.mts";
import { basicCols, ClubCell, clubCol, nameCol } from "../ui/bits";
import { Grid, Panel, Top } from "../ui/Layout";
import { Room } from "../ui/Room";
import { ClubMenu } from "../ui/ClubMenu";
import { Crest, Empty, Pick, Rating, Tabs } from "../ui/parts";
import { Badge, Spotlight } from "../ui/PlayerCard";
import {
  act,
  fail,
  freshDeal,
  openPlayer,
  openPlayerFromButton,
  propose,
  setDraft,
  use,
  useFranchise,
  useTab,
} from "../ui/store";
import { atPosition, listedPositions } from "../franchise/positions.mts";
import {
  byAge,
  byClub,
  byContract,
  byHit,
  byPosition,
  byRole,
  byWord,
  inBudget,
  matches,
  type Kit,
} from "../franchise/filters.mts";
import { FilterBar, FilterTable, nameOfRow, NoneLeft, useFilter } from "../ui/Filters";
import { Table } from "../ui/Table";

import { tabsOf } from "../ui/pages.mts";
import { ProScouting } from "./ProScouting";
const tabs = tabsOf.Trades;
export function Trades({ l }: { l: League }) {
  const [tab, setTab] = useTab("Trades", tabs);
  const count = offersForClub(l).length;
  const saved = useFranchise((s) => s.draft);
  const draft = useMemo(() => saved ?? freshDeal(l), [saved, l]);
  return (
    <main className="work fx-page fx-trades">
      <Top
        title="Trades"
        note={`${money(payroll(l, l.user).space)} cap space, ${payroll(l, l.user).count} of ${l.config.roster} players`}
        tabs={
          <Tabs
            label="Trades"
            list={l.conditions.length ? tabs : tabs.filter((t) => t !== "Conditional picks")}
            value={tab}
            onChange={setTab}
            names={count ? { Offers: `Offers (${count})` } : undefined}
          />
        }
      />
      {tab === "Trade" && <TradeDesk l={l} deal={draft} onChange={setDraft} />}
      {tab === "Offers" && (
        <Grid className="trade-offers-grid">
          <div className="fx-fill">
            <Offers
              l={l}
              onCounter={(d) => {
                setDraft({
                  ...d,
                  id: "draft",
                  clubs: [d.clubs[1], d.clubs[0]],
                  players: [d.players[1], d.players[0]],
                  picks: [d.picks[1], d.picks[0]],
                  retain: d.retain,
                  terms: d.terms,
                });
                setTab("Trade");
              }}
            />
            <OwnBlock l={l} />
          </div>
          <Panel title="Potential trade targets">
            <Block l={l} />
          </Panel>
        </Grid>
      )}
      {tab === "Conditional picks" && (
        <Table
          label="Conditional picks"
          empty={
            <>
              No pick depends on anything now. You can add a condition to a pick when you build a
              trade.
              <button onClick={() => setTab("Trade")}>Build a trade</button>
            </>
          }
          rows={l.conditions}
          id={(c) => c.id}
          cols={[
            {
              key: "pick",
              label: "Pick",
              text: true,
              value: (c) =>
                pickLabel(
                  l,
                  l.picks.find((k) => k.id === c.pick)!,
                ),
            },
            {
              key: "from",
              label: "From",
              text: true,
              value: (c) => clubOf(l, c.from).short,
              show: (c) => <ClubCell l={l} id={c.from} full />,
            },
            {
              key: "to",
              label: "To",
              text: true,
              value: (c) => clubOf(l, c.to).short,
              show: (c) => <ClubCell l={l} id={c.to} full />,
            },
            { key: "terms", label: "Condition", text: true, value: (c) => termsText(l, c) },
          ]}
        />
      )}
      {tab === "Log" && <Log l={l} />}
      {tab === "Pro scouting" && <ProScouting l={l} />}
    </main>
  );
}
/** Everything clubs did, by kind and club */
export function Log({ l }: { l: League }) {
  const rows = useMemo(() => transactionRows(l), [l]);
  const names = useMemo(() => nameIndex(l), [l]);
  type R = (typeof rows)[number];
  const f = useFilter<R>("Log", rows, {
    search: (r) => r.search,
    facets: [byWord("kind", "Type", "All moves", rows, (r) => r.kind), byClub(l, (r) => r.clubs)],
  });
  return (
    <div className="fx-fill">
      <FilterBar of={f} what={["move", "moves"]} hint="Player, pick, team or date" />
      <Table
        label="Transaction log"
        filter={f.mark}
        empty={<NoneLeft of={f} empty="No moves yet." />}
        rows={f.rows}
        id={(r) => String(r.i)}
        cols={[
          {
            key: "date",
            label: "Date",
            text: true,
            value: (r) => r.date,
            show: (r) => <time dateTime={r.date}>{r.date}</time>,
          },
          { key: "kind", label: "Type", text: true, value: (r) => r.kind },
          {
            key: "clubs",
            label: "Teams",
            text: true,
            value: (r) => r.clubs.map((c) => clubOf(l, c).short).join(", "),
            show: (r) => (
              <span className="fx-pair">
                {r.clubs.map((c, i) => (
                  <ClubCell key={i} l={l} id={c} />
                ))}
              </span>
            ),
          },
          {
            key: "text",
            label: "Details",
            text: true,
            value: (r) => r.text,
            show: (r) =>
              r.participants ? (
                receiptParts(r).map((part, i) =>
                  part.id && l.players[part.id]?.id === part.id ? (
                    <button key={i} className="fx-name" onClick={() => openPlayer(part.id!)}>
                      {part.text}
                    </button>
                  ) : (
                    <Linked
                      key={i}
                      l={l}
                      text={part.text}
                      players={[]}
                      clubs={r.clubs.map((id) => clubOf(l, id))}
                    />
                  ),
                )
              ) : (
                <Linked
                  l={l}
                  text={r.text}
                  players={r.kind === "Staff" ? [] : peopleIn(names, r.text)}
                  clubs={r.clubs.map((id) => clubOf(l, id))}
                />
              ),
          },
        ]}
      />
    </div>
  );
}
function TradeDesk({ l, deal, onChange }: { l: League; deal: Deal; onChange: (d: Deal) => void }) {
  // Pieces that moved since the draft was built drop out of it.
  const clean = useMemo((): Deal => {
    const at = (i: 0 | 1) =>
      deal.players[i].filter(
        (id) =>
          l.players[id]?.clubId === deal.clubs[i] &&
          ["club", "minors", "rights"].includes(l.players[id].status),
      );
    const pk = (i: 0 | 1) =>
      deal.picks[i].filter((id) => l.picks.find((k) => k.id === id)?.owner === deal.clubs[i]);
    const players: Deal["players"] = [at(0), at(1)];
    const retain = Object.fromEntries(
      Object.entries(deal.retain ?? {}).filter(
        ([id, share]) => share && players.flat().includes(id),
      ),
    );
    const picks: Deal["picks"] = [pk(0), pk(1)];
    const terms = Object.fromEntries(
      Object.entries(deal.terms ?? {}).filter(
        ([id, t]) =>
          picks.flat().includes(id) &&
          (t.kind === "playoffs" || t.kind === "lottery" || players.flat().includes(t.subject)),
      ),
    );
    const moves = Object.fromEntries(
      Object.entries(deal.moves ?? {}).filter(
        ([id, to]) =>
          l.players[id]?.status !== to &&
          (players[1].includes(id) ||
            (l.players[id]?.clubId === l.user && !players[0].includes(id))),
      ),
    );
    return { ...deal, players, picks, retain, terms, moves };
  }, [deal, l]);
  const [details, showDetails] = useState<{
    id: string;
    side: 0 | 1;
    origin: HTMLButtonElement;
  } | null>(null);
  const viewingPlayer = useFranchise((s) => s.player);
  const profileOrigin = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    if (viewingPlayer || !profileOrigin.current) return;
    profileOrigin.current.focus({ preventScroll: true });
    profileOrigin.current = null;
  }, [viewingPlayer]);
  const dragging = useRef<{ id: string; side: 0 | 1 } | null>(null);
  const fitsAt = useMemo(
    () => clean.clubs.map((id, i) => tradeFitsAt(l, id, clean.players[i])),
    [l, clean],
  );
  const verdict = judge(l, clean);
  const priorities = useMemo(() => tradeNeeds(l, clean), [l, clean]);
  const some = clean.players.flat().length + clean.picks.flat().length > 0;
  const includesPlayers = clean.players.flat().length > 0;
  const [tip, setTip] = useState("");
  const [expandedFilters, setExpandedFilters] = useState([false, false]);
  const offered = useMemo(() => new Set(publicTradeBlock(l).map((x) => x.p.id)), [l]);
  const assets = (i: 0 | 1) =>
    Object.values(l.players)
      .filter((p) => p.clubId === clean.clubs[i] && ["club", "minors", "rights"].includes(p.status))
      .map((p) => ({ p }));
  const kitFor = (i: 0 | 1): Kit<{ p: Player }> => ({
    search: nameOfRow,
    facets: [
      byPosition(),
      byAge(l),
      byHit(),
      byContract(),
      {
        key: "overall",
        label: "Overall",
        any: "Any OVR",
        choices: [70, 75, 80, 85, 90].map((n) => ({
          id: String(n),
          name: n + "+ OVR",
          fits: ({ p }) => (visibleOverall(l, p) ?? -1) >= n,
        })),
      },
    ],
    quick: [
      i
        ? {
            key: "block",
            name: "Possible targets",
            title: "Possible targets based on public evidence",
            fits: (r) => offered.has(r.p.id),
          }
        : {
            key: "block",
            name: "On your block",
            title: "Players you put on the trade block",
            fits: (r) => l.block.includes(r.p.id),
          },
      {
        key: "wants",
        name: "Wants a trade",
        title: "Player has requested a trade",
        fits: (r) => !!r.p.request,
      },
    ],
  });
  const filters = [
    useFilter("Trade home", assets(0), kitFor(0)),
    useFilter("Trade away", assets(1), kitFor(1)),
  ];
  /** The player under the pointer, whose card is shown */
  const [seen, setSeen] = useState("");
  const shown =
    l.players[
      clean.players.flat().includes(seen)
        ? seen
        : (clean.players[1].at(-1) ?? clean.players[0].at(-1) ?? seen)
    ];
  /** Before a player is chosen, the best one they have */
  const best = roster(l, clean.clubs[1]).sort((a, b) => byVisibleOverall(l, a, b))[0];
  const preview = shown ?? best;
  const [homeOrder, sortHome] = useTab("Trade order home", orders);
  const [awayOrder, sortAway] = useTab("Trade order away", orders);
  const [homeKind, listHome] = useTab("Trade list home", kinds);
  const [awayKind, listAway] = useTab("Trade list away", kinds);
  const fix = (f: Fix) => {
    if (f.kind === "move") return onChange({ ...clean, moves: { ...clean.moves, [f.id]: f.to } });
    try {
      const r = askToWaive(l, f.id, f.to);
      use(r.league);
      setTip(r.text);
    } catch (e) {
      fail(e);
    }
  };
  const toggle = (kind: "players" | "picks", i: 0 | 1, id: string) => {
    const next = structuredClone(clean);
    next[kind][i] = next[kind][i].includes(id)
      ? next[kind][i].filter((x) => x !== id)
      : [...next[kind][i], id];
    if (kind === "players") setSeen(id);
    setTip("");
    onChange(next);
  };
  const side = (i: 0 | 1) => {
    const club = clubOf(l, clean.clubs[i]),
      receiving = clubName(clubOf(l, clean.clubs[1 - i])),
      cap = payroll(l, club.id);
    const category = i ? awayKind : homeKind,
      rival = rivalOf(l, club.id);
    const { rows: pickRows, years } = draftInventory(l, club.id);
    const f = filters[i],
      by = i ? awayOrder : homeOrder;
    const advancedCount = f.active.filter((a) => a.key !== "position" && a.key !== "search").length;
    const place = { Roster: "club", Affiliate: "minors", "Unsigned rights": "rights" } as const;
    const inPlace = (p: Player) =>
      category === "Everything" || (category !== "Picks" && p.status === place[category]);
    const fits = f.rows.map((r) => r.p).filter(inPlace);
    // Whoever is in the trade stays in sight.
    const list = [
      ...fits,
      ...clean.players[i].map((id) => l.players[id]).filter((p) => !fits.includes(p)),
    ].sort((a, b) => inOrder(l, by, a, b));
    const picks = pickRows.filter(
      ({ k, label, reason }) =>
        clean.picks[i].includes(k.id) ||
        ((category === "Picks" ||
          (category === "Everything" && !reason && f.active.every((a) => a.key === "search"))) &&
          matches(label + " " + reason, f.picked.search ?? "")),
    );
    return (
      <section
        key={i}
        className="fx-panel trade-team"
        data-filters-open={expandedFilters[i] || undefined}
      >
        <header className="trade-team-heading">
          {!i && <Crest club={club} size={64} />}
          {i ? (
            <ClubMenu
              l={l}
              value={club.id}
              onChange={(id) => {
                setSeen("");
                setTip("");
                onChange({
                  ...clean,
                  clubs: [l.user, id],
                  players: [clean.players[0], []],
                  picks: [clean.picks[0], []],
                });
              }}
            />
          ) : (
            <h2>{clubName(club)}</h2>
          )}
          <span className="fx-muted">
            {club.plan} · {money(cap.space)} space · {cap.count} players
          </span>
          {rival && (
            <div className="trade-gm-priorities">
              <div>
                <strong>Wants</strong> · {priorities.wants}
              </div>
              <div>
                <strong>{some ? "Needs after trade" : "Needs"}</strong> · {priorities.needs}
              </div>
              <details>
                <summary>GM priorities</summary>
                <p>{rivalText(rival)}.</p>
                <p>
                  Depth counts available players by primary position, including projected recalls
                  and assignments. A need does not guarantee a deal.
                </p>
              </details>
            </div>
          )}
        </header>
        <FilterBar
          of={
            category === "Picks"
              ? { ...f, kit: { search: f.kit.search }, rows: [], active: [], total: 0 }
              : { ...f, rows: fits.map((p) => ({ p })), total: assets(i).length }
          }
          hint={category === "Picks" ? "Search picks" : "Search"}
          label={`Filters for ${clubName(club)}`}
          end={
            category !== "Picks" && (
              <>
                <Pick
                  label={`Order for ${clubName(club)}`}
                  hide
                  value={by}
                  list={orders}
                  onChange={i ? sortAway : sortHome}
                />
                <button
                  className="trade-more-filters"
                  aria-expanded={expandedFilters[i]}
                  onClick={() =>
                    setExpandedFilters(expandedFilters.map((open, n) => (n === i ? !open : open)))
                  }
                >
                  {expandedFilters[i] ? "Fewer filters" : "More filters"}
                  {advancedCount ? ` (${advancedCount})` : ""}
                </button>
              </>
            )
          }
        >
          <Pick
            label={`Show for ${clubName(club)}`}
            hide
            value={category}
            list={kinds}
            onChange={i ? listAway : listHome}
          />
        </FilterBar>
        <div
          className="fx-assets fx-panel-body"
          tabIndex={0}
          role="group"
          aria-label={`${clubName(club)} players and picks`}
        >
          {!list.length && !picks.length && (
            <Empty>
              {category === "Picks" ? (
                f.picked.search ? (
                  <>
                    No draft picks found for “{f.picked.search}”.
                    <button
                      onClick={(event) => {
                        event.currentTarget
                          .closest(".fx-panel")
                          ?.querySelector<HTMLInputElement>(".fx-filters [type=search]")
                          ?.focus();
                        f.set("search", "");
                      }}
                    >
                      Clear search
                    </button>
                  </>
                ) : (
                  "No picks on file."
                )
              ) : (
                <NoneLeft of={f} empty="No players in this list." />
              )}
            </Empty>
          )}
          {list.map((p) => {
            const knowledge = viewerKnowledge(l, p);
            const fit = unsignedRights(p) ? null : fitsAt[1 - i](p);
            const stats = tradeStats(l, p);
            const index = displayedMarket(l, p);
            const selected = clean.players[i].includes(p.id);
            return (
              <div className="trade-piece" key={p.id} data-selected={selected || undefined}>
                <label
                  className="trade-piece-pick"
                  draggable
                  onDragStart={(e) => {
                    dragging.current = { id: p.id, side: i };
                    e.dataTransfer.setData("text/plain", p.name);
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onDragEnd={() => (dragging.current = null)}
                  title={dealText(l, p)}
                  onMouseEnter={() => !clean.players.flat().length && setSeen(p.id)}
                  onFocus={() => setSeen(p.id)}
                >
                  <input
                    type="checkbox"
                    aria-label={p.name + " in proposal"}
                    checked={selected}
                    onChange={() => toggle("players", i, p.id)}
                  />
                  <Badge l={l} p={p} size="small" />
                  <span>{p.name}</span>
                  {knowledge ? (
                    <span title="Scouted overall">{knowledge.label}</span>
                  ) : (
                    <Rating v={overall(p)} />
                  )}
                </label>
                <button
                  id={"trade-fit-" + p.id}
                  onFocus={() => !clean.players.flat().length && setSeen(p.id)}
                  className="trade-fit"
                  aria-haspopup="dialog"
                  aria-label={
                    fit
                      ? `Review ${p.name} with ${receiving}. Fit: ${fit.label}.${fit.signals.length ? " " + fit.confidence + " confidence." : ""}`
                      : `Review scouting for ${p.name}`
                  }
                  title={fit?.signals[0]?.reason ?? fit?.explanation}
                  onClick={(e) => showDetails({ id: p.id, side: i, origin: e.currentTarget })}
                >
                  {fit ? (fit.signals.length ? `Fit: ${fit.label}` : "Compare") : "Scouting"}
                  {fit && fit.signals.length > 0 && <small>{fit.confidence} confidence</small>}
                </button>
                <div className="trade-piece-facts">
                  <small>
                    {listedPositions(p)} · Age {ageOf(l, p)}
                    {p.contract ? ` · ${money(hit(p))} × ${p.contract.years} yr` : " · Unsigned"}
                    {p.request
                      ? " · Requested trade"
                      : clauseStops(l, p, clean.clubs[1 - i])
                        ? " · Consent required"
                        : p.status === "minors"
                          ? " · Affiliate"
                          : ""}
                  </small>
                </div>

                {index !== null ? (
                  <small
                    className="trade-piece-stats trade-index"
                    title="Current play and contract, with first overall worth 100. Team needs and projected development can change the asking price."
                  >
                    <span>
                      {knowledge ? "Est. market" : "Market"} {index.toFixed(1)}
                      {index > 100
                        ? " · " + (index / 100).toFixed(2) + "× No. 1"
                        : index < 0
                          ? " · Cap cost"
                          : ""}
                    </span>
                    <meter
                      min={0}
                      max={100}
                      value={Math.max(0, Math.min(100, index))}
                      aria-label="Market value against first overall"
                      aria-valuetext={index.toFixed(1)}
                    />
                    {stats && <span>{stats}</span>}
                  </small>
                ) : (
                  stats && <small className="trade-piece-stats">{stats}</small>
                )}
              </div>
            );
          })}
          {category === "Picks" && <p className="fx-muted">Drafts on file: {years.join(", ")}</p>}
          {picks.map(({ k, label, reason }) => (
            <label key={k.id}>
              <input
                type="checkbox"
                disabled={!!reason && !clean.picks[i].includes(k.id)}
                checked={clean.picks[i].includes(k.id)}
                onChange={() => toggle("picks", i, k.id)}
              />
              <span>
                {label}
                {reason && <small> · {reason}</small>}
              </span>
            </label>
          ))}
        </div>
      </section>
    );
  };
  return (
    <div className="fx-trade">
      {side(0)}
      <div className="fx-fill">
        <section
          className="fx-panel fx-verdict-box"
          onDragOver={(e) => {
            if (dragging.current) {
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
            }
          }}
          onDrop={(e) => {
            const p = dragging.current;
            if (!p) return;
            e.preventDefault();
            dragging.current = null;
            if (
              !clean.players[p.side].includes(p.id) &&
              l.players[p.id]?.clubId === clean.clubs[p.side]
            )
              toggle("players", p.side, p.id);
          }}
        >
          <h2>Proposal</h2>
          <div className="fx-panel-body fx-verdict">
            {some && <Terms l={l} d={clean} onChange={onChange} />}
            {!some && <Openers l={l} />}
            {some && (
              <>
                <div className="fx-interest" role="status">
                  {!includesPlayers && (
                    <i
                      data-ok={verdict.ok || undefined}
                      style={{
                        width:
                          Math.min(
                            100,
                            Math.max(3, (verdict.get / Math.max(0.1, verdict.need)) * 100),
                          ) + "%",
                      }}
                    />
                  )}
                  <span>
                    {includesPlayers && !verdict.problems.length
                      ? "Review the terms before submitting an offer."
                      : verdict.text}
                    {!includesPlayers &&
                    !verdict.problems.length &&
                    verdict.need > 0 &&
                    verdict.get > verdict.need
                      ? " Offer covers " +
                        Math.round((100 * verdict.get) / verdict.need) +
                        "% of their ask."
                      : ""}
                  </span>
                </div>
                <Room l={l} d={clean} />
                {verdict.problems.slice(1).map((p) => (
                  <p key={p} className="fx-muted">
                    {p}
                  </p>
                ))}
                {verdict.fixes.length > 0 && (
                  <div className="fx-actions">
                    {verdict.fixes.map((f) => (
                      <button key={f.kind + f.id + f.to} onClick={() => fix(f)}>
                        {f.label}
                      </button>
                    ))}
                  </div>
                )}
                <Moves l={l} d={clean} auto={verdict.auto} onChange={onChange} />
                <Caps l={l} d={clean} caps={verdict.caps} />
              </>
            )}
            {tip && <p role="status">{tip}</p>}
          </div>
          <div className="fx-actions fx-trade-actions">
            <button
              className="primary"
              disabled={includesPlayers ? !!verdict.problems.length : !verdict.ok}
              onClick={(e) =>
                reviewTrade(
                  l,
                  clean,
                  e.currentTarget,
                  () => {
                    if (!verdict.ok) return setTip("They declined this proposal.");
                    const awaitingClearance = Object.entries(clean.moves ?? {}).some(
                      ([id, to]) => to === "minors" && needsWaivers(l, l.players[id]),
                    );
                    const note = awaitingClearance
                      ? "Trade completed. AHL assignments are pending for players on waivers."
                      : "Trade completed.";
                    if (act((x) => trade(x, clean), note)) onChange(freshDeal(l, clean.clubs[1]));
                  },
                  includesPlayers,
                )
              }
            >
              Review trade
            </button>
            <button
              disabled={!some || (!includesPlayers && verdict.ok) || verdict.problems.length > 0}
              onClick={() => {
                if (includesPlayers)
                  return setTip(
                    "They want " +
                      priorities.wants.toLowerCase() +
                      ". " +
                      priorities.needs +
                      ". Submit an offer for their decision.",
                  );
                const c = counter(l, clean);
                if (!c) return setTip("No single change on your side would make this work.");
                const next = structuredClone(clean);
                if (c.kind === "retain") next.retain = { ...next.retain, [c.id]: c.share! };
                else next[c.kind === "player" ? "players" : "picks"][0].push(c.id);
                setTip(
                  `They would accept if you ${c.kind === "retain" ? "keep" : "add"} ${c.label}. It is in the proposal now.`,
                );
                onChange(next);
              }}
            >
              Ask what they want
            </button>
            <button
              disabled={!some}
              onClick={() => {
                setTip("");
                onChange(freshDeal(l, clean.clubs[1]));
              }}
            >
              Clear
            </button>
          </div>
        </section>
        {preview && <Spotlight l={l} p={preview} />}
      </div>
      {side(1)}
      {details && (
        <TradePlayer
          l={l}
          p={l.players[details.id]}
          fit={
            unsignedRights(l.players[details.id])
              ? null
              : fitsAt[1 - details.side](l.players[details.id])
          }
          to={clean.clubs[1 - details.side]}
          origin={details.origin}
          close={() => showDetails(null)}
          openProfile={(detail) => {
            profileOrigin.current = details.origin;
            openPlayerFromButton(details.id, detail);
          }}
        />
      )}
    </div>
  );
}
/** Before anything is chosen: players on offer who would play the biggest part for the user */
function Openers({ l }: { l: League }) {
  const list = useMemo(() => {
    const { space } = payroll(l, l.user);
    return publicTradeBlock(l)
      .filter(({ p }) => hit(p) <= space + l.config.cap * 0.05 && visibleOverall(l, p) !== null)
      .sort((a, b) => byVisibleOverall(l, a.p, b.p))
      .slice(0, 4);
  }, [l]);
  if (!list.length) return <Empty>Check players and picks on both sides, or drag them here.</Empty>;
  return (
    <div className="trade-openers">
      <h3>Who could help you now</h3>
      <ul className="fx-options">
        {list.map(({ p }) => (
          <li key={p.id}>
            <Badge l={l} p={p} size="small" />
            <span>
              <strong>
                {p.name}, {viewerKnowledge(l, p)?.label ?? overall(p)}
              </strong>
              <small>From {clubOf(l, p.clubId!).city}</small>
            </span>
            <button aria-label={`Start a trade for ${p.name}`} onClick={() => propose(p.id)}>
              Start
            </button>
          </li>
        ))}
      </ul>
      <p className="fx-muted">Or choose players and picks on both sides.</p>
    </div>
  );
}
const orders = [
  "Best first",
  "Market value",
  "Youngest first",
  "Cheapest first",
  "Most expensive first",
] as const;
type Order = (typeof orders)[number];
function inOrder(l: League, by: Order, a: Player, b: Player) {
  const byName = () => a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
  if (by === "Best first") return byVisibleOverall(l, a, b);
  if (by === "Market value") {
    const av = displayedMarket(l, a),
      bv = displayedMarket(l, b);
    return av === null || bv === null
      ? Number(av === null) - Number(bv === null) || byName()
      : bv - av || byName();
  }
  return (
    (by === "Youngest first"
      ? ageOf(l, a) - ageOf(l, b)
      : (hit(a) - hit(b)) * (by === "Cheapest first" ? 1 : -1)) || byName()
  );
}
const kinds = ["Everything", "Roster", "Affiliate", "Unsigned rights", "Picks"] as const;
type Kind = (typeof kinds)[number];
function rosterMoveText(l: League, p: Player, to: "club" | "minors", applyWaivers: boolean) {
  if (to === "club") return `Recall ${p.name} to the NHL`;
  if (applyWaivers && needsWaivers(l, p)) return `Place ${p.name} on waivers for AHL assignment`;
  return `Assign ${p.name} to the AHL`;
}

/** Recalls and assignments that happen together with the trade */
function Moves({
  l,
  d,
  auto,
  onChange,
}: {
  l: League;
  d: Deal;
  auto: Verdict["auto"];
  onChange: (d: Deal) => void;
}) {
  const own = Object.entries(d.moves ?? {});
  if (!own.length && !auto.length) return null;
  return (
    <ul className="fx-list" aria-label="Roster moves with this trade">
      {own.map(([id, to]) => (
        <li key={id}>
          <span>{rosterMoveText(l, l.players[id], to, true)}</span>
          <button
            onClick={() => {
              const moves = { ...d.moves };
              delete moves[id];
              onChange({ ...d, moves });
            }}
          >
            Undo
          </button>
        </li>
      ))}
      {auto.map((m) => (
        <li key={m.id}>
          <span className="fx-muted">
            Their roster move · {rosterMoveText(l, l.players[m.id], m.to, !!l.config.nhlRules)}
          </span>
        </li>
      ))}
    </ul>
  );
}
/** Payroll before and after, from the same numbers as the Contracts page */
function Caps({ l, d, caps }: { l: League; d: Deal; caps: Verdict["caps"] }) {
  return (
    <table className="fx-caps">
      <thead>
        <tr>
          <th>After the trade</th>
          {d.clubs.map((id) => (
            <th key={id}>{clubOf(l, id).short}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {(
          [
            ["Payroll", (c) => money(c.used)],
            ["Cap space", (c) => money(c.space)],
            ["Players", (c) => String(c.count)],
          ] as [string, (c: Verdict["caps"][number]["after"]) => string][]
        ).map(([name, show]) => (
          <tr key={name}>
            <th>{name}</th>
            {caps.map((c, i) => (
              <td key={i} data-bad={(name === "Cap space" && c.after.space < 0) || undefined}>
                {show(c.before) !== show(c.after) && <small>{show(c.before)} → </small>}
                {show(c.after)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
/** Who another club could take if they were sent down now */
function OwnBlock({ l }: { l: League }) {
  const own = l.block.filter((id) => l.players[id]?.clubId === l.user).map((id) => l.players[id]);
  return (
    <Panel title="Your trade block">
      {own.length ? (
        <ul className="fx-list fx-block">
          {own.map((p) => (
            <li key={p.id}>
              <Badge l={l} p={p} />
              <div>
                <button className="fx-name" onClick={() => openPlayer(p.id)}>
                  {p.name}, {p.position}, {viewerKnowledge(l, p)?.label ?? overall(p)}
                </button>
                <small className="fx-muted">{dealText(l, p)}</small>
              </div>
              <button onClick={() => propose(p.id)}>Offer in a trade</button>
              <button onClick={() => act((n) => toggleBlock(n, p.id))}>Remove</button>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>
          Nobody. Put a player on the block from their page, and other clubs call about them first.
        </Empty>
      )}
    </Panel>
  );
}
function Block({ l }: { l: League }) {
  const rows = publicTradeBlock(l);
  type R = (typeof rows)[number];
  return (
    <FilterTable<R>
      label="Possible targets based on public evidence"
      kit={{
        search: nameOfRow,
        facets: [byPosition(), byAge(l), byHit(), byContract(), byRole(l)],
        quick: [inBudget(l, (r) => hit(r.p))],
      }}
      tight
      rows={rows}
      id={(r) => r.p.id}
      sort={{ key: "ovr", dir: -1 }}
      empty="Nobody is available right now."
      cols={[
        nameCol(l),
        clubCol(l),
        ...basicCols<R>(l),
        { key: "why", label: "Why", text: true, value: (r) => r.reason },
        {
          key: "deal",
          label: "Contract",
          text: true,
          value: (r) => (r.p.contract ? hit(r.p) : 0),
          show: (r) =>
            r.p.contract ? `${money(hit(r.p))} × ${r.p.contract.years}` : dealText(l, r.p),
        },
        {
          key: "go",
          label: "",
          value: () => null,
          show: (r) => <button onClick={() => propose(r.p.id)}>Propose a trade</button>,
        },
      ]}
    />
  );
}
const sentence = (s: string) => s[0].toUpperCase() + s.slice(1);
/** What each side sends. With onChange the extra terms can be edited. */
function Terms({ l, d, onChange }: { l: League; d: Deal; onChange?: (d: Deal) => void }) {
  return (
    <div className="fx-terms">
      {[0, 1].map((i) => (
        <div key={i}>
          <h3>{clubOf(l, d.clubs[i]).short} send</h3>
          {d.players[i].map((id) => (
            <div key={id} className="fx-term">
              <Badge l={l} p={l.players[id]} />
              <button className="fx-name" onClick={(e) => openPlayerFromButton(id, e.detail)}>
                {l.players[id].name}, {l.players[id].position},{" "}
                {viewerKnowledge(l, l.players[id])?.label ?? overall(l.players[id])}
              </button>
              <small className="fx-muted">{dealText(l, l.players[id])}</small>
              {onChange && l.players[id].contract ? (
                <select
                  aria-label={`Salary ${clubOf(l, d.clubs[i]).short} keep paying for ${l.players[id].name}`}
                  value={d.retain?.[id] ?? 0}
                  onChange={(e) =>
                    onChange({ ...d, retain: { ...d.retain, [id]: +e.target.value } })
                  }
                >
                  <option value={0}>No salary kept</option>
                  {[0.1, 0.25, 0.5].map((v) => (
                    <option key={v} value={v}>
                      Keep {v * 100}% ({money(hit(l.players[id]) * v)})
                    </option>
                  ))}
                </select>
              ) : (
                !!d.retain?.[id] && (
                  <span className="fx-muted">{d.retain[id] * 100}% of salary kept</span>
                )
              )}
            </div>
          ))}
          {d.picks[i].map((id) => {
            const k = l.picks.find((x) => x.id === id)!,
              t = d.terms?.[id];
            const choices = onChange
              ? termChoices(l, k, d.clubs[i], d.clubs[1 - i], d.players[1 - i])
              : [];
            return (
              <div key={id} className="fx-term">
                <span>{pickLabel(l, k)}</span>
                {choices.length > 0 ? (
                  <select
                    aria-label={`Condition on ${pickLabel(l, k)}`}
                    value={t ? JSON.stringify(t) : ""}
                    onChange={(e) => {
                      const terms = { ...d.terms };
                      if (e.target.value) terms[id] = JSON.parse(e.target.value);
                      else delete terms[id];
                      onChange!({ ...d, terms });
                    }}
                  >
                    <option value="">No condition</option>
                    {[
                      ...choices,
                      ...(t && !choices.some((c) => JSON.stringify(c) === JSON.stringify(t))
                        ? [t]
                        : []),
                    ].map((c) => (
                      <option key={JSON.stringify(c)} value={JSON.stringify(c)}>
                        {sentence(termsText(l, c))}
                      </option>
                    ))}
                  </select>
                ) : (
                  t && <span className="fx-muted">{sentence(termsText(l, t))}</span>
                )}
              </div>
            );
          })}
          {!d.players[i].length && !d.picks[i].length && <span className="fx-muted">Nothing</span>}
        </div>
      ))}
    </div>
  );
}
function Offers({ l, onCounter }: { l: League; onCounter: (d: Deal) => void }) {
  const offers = offersForClub(l);
  if (!offers.length)
    return (
      <Panel title="Offers to you">
        <Empty>No offers right now. Other clubs call when they want one of your players.</Empty>
      </Panel>
    );
  return (
    <Panel title="Offers to you">
      <div className="fx-offers">
        {offers.map((d) => {
          const answer = reviewOffer(l, d);
          const v = judge(l, d);
          return (
            <section key={d.id}>
              <h2>
                <Crest club={clubOf(l, d.clubs[0])} size={30} />
                <span>{clubName(clubOf(l, d.clubs[0]))}</span>
              </h2>
              <span className="fx-muted">Received {shortDate(d.date)}</span>
              {v.problems.map((x) => (
                <p key={x} className="fx-alert">
                  {x}
                </p>
              ))}
              <Terms l={l} d={d} />
              <Room l={l} d={d} />
              {v.problems.length > 0 && v.fixes.length > 0 && (
                <p className="fx-muted">Use Change it to add the roster move or ask the player.</p>
              )}
              <div className="fx-actions">
                <button
                  className="primary"
                  disabled={v.problems.length > 0}
                  onClick={(e) =>
                    reviewTrade(l, d, e.currentTarget, () =>
                      act((x) => answer(x, "accept"), "Trade completed. See Trade history."),
                    )
                  }
                >
                  Accept
                </button>
                <button onClick={() => onCounter(d)}>Change it</button>
                <button onClick={() => act((x) => answer(x, "decline"), "Offer declined.")}>
                  Decline
                </button>
              </div>
            </section>
          );
        })}
      </div>
    </Panel>
  );
}
