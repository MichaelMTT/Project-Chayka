import { useMemo, useState } from "react";
import { matches } from "../ui/find";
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
  talksWith,
  claim,
  counter,
  dealText,
  judge,
  payroll,
  pickLabel,
  trade,
  tradeBlock,
  toggleBlock,
  needsWaivers,
  type Fix,
  type Verdict,
} from "../franchise/market.mts";
import { rivalOf, rivalText } from "../franchise/rivals.mts";
import { roleAt } from "../franchise/tradeRole.mts";
import type { Deal, League, Player } from "../franchise/types.mts";
import {
  basicCols,
  ClubCell,
  clubCol,
  dealCols,
  nameCol,
  potentialCol,
  TalkButton,
} from "../ui/bits";
import { Grid, Panel, Top } from "../ui/Layout";
import { Room } from "../ui/Room";
import { ClubMenu } from "../ui/ClubMenu";
import { Crest, Empty, Pick, Rating, Tabs } from "../ui/parts";
import { Badge, PlayerList, Spotlight } from "../ui/PlayerCard";
import {
  act,
  fail,
  freshDeal,
  openPlayer,
  propose,
  setDraft,
  use,
  useFranchise,
  useTab,
} from "../ui/store";
import { atPosition, listedPositions } from "../franchise/positions.mts";
import { PositionTable, PositionPick, usePosition } from "../ui/PositionTable";
import { Table } from "../ui/Table";
import { OfferSheets } from "./Restricted";

const tabs = [
  "Trade",
  "Offers",
  "Free agents",
  "Offer sheets",
  "Waivers",
  "Conditional picks",
  "Log",
] as const;
type Row = { p: Player };
export function Transactions({ l }: { l: League }) {
  const [tab, setTab] = useTab("Transactions", tabs);
  const saved = useFranchise((s) => s.draft);
  const draft = useMemo(() => saved ?? freshDeal(l), [saved, l]);
  return (
    <main className="work fx-page">
      <Top
        title="Transactions"
        note={`${money(payroll(l, l.user).space)} cap space, ${payroll(l, l.user).count} of ${l.config.roster} players`}
        tabs={
          <Tabs
            label="Transactions"
            list={l.conditions.length ? tabs : tabs.filter((t) => t !== "Conditional picks")}
            value={tab}
            onChange={setTab}
            names={l.offers.length ? { Offers: `Offers (${l.offers.length})` } : undefined}
          />
        }
      />
      {tab === "Trade" && <TradeDesk l={l} deal={draft} onChange={setDraft} />}
      {tab === "Offers" && (
        <Grid cols="minmax(20rem,1fr) minmax(0,2.6fr)">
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
          <Panel title="On the block around the league">
            <Block l={l} />
          </Panel>
        </Grid>
      )}
      {tab === "Free agents" && <FreeAgents l={l} />}
      {tab === "Offer sheets" && <OfferSheets l={l} />}
      {tab === "Waivers" && (
        <Grid
          cols="minmax(0,1fr)"
          rows={l.waivers.length ? "minmax(0,1fr) minmax(0,1.15fr)" : "7rem minmax(0,1fr)"}
        >
          <Panel title="On waivers today">
            <Table
              label="Waivers"
              rows={l.waivers.map((w) => ({ p: l.players[w.playerId], w }))}
              id={(r) => r.p.id}
              empty="Nobody is on waivers today."
              cols={[
                nameCol(l),
                clubCol(l),
                ...basicCols<Row & { w: League["waivers"][number] }>(l),
                ...dealCols<Row & { w: League["waivers"][number] }>(),
                {
                  key: "claim",
                  label: "",
                  value: () => null,
                  show: (r) =>
                    r.w.clubId === l.user ? (
                      <span className="fx-muted">Yours. Settles tomorrow</span>
                    ) : (
                      <button onClick={() => act((x) => claim(x, r.p.id))}>
                        {r.w.claims.includes(l.user) ? "Withdraw claim" : "Claim"}
                      </button>
                    ),
                },
              ]}
            />
          </Panel>
          <Grid cols="minmax(0,1.6fr) minmax(0,1fr)">
            <Panel title="Your players another club could claim">
              <Exposed l={l} />
            </Panel>
            <Panel title="Latest on the wire">
              <Wire l={l} />
            </Panel>
          </Grid>
        </Grid>
      )}
      {tab === "Conditional picks" && (
        <Table
          label="Conditional picks"
          empty="No pick depends on anything now."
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
      {tab === "Log" && (
        <Table
          label="Transaction log"
          empty="No moves yet."
          rows={l.moves.map((m, i) => ({ ...m, i }))}
          id={(r) => String(r.i)}
          cols={[
            {
              key: "date",
              label: "Date",
              text: true,
              value: (r) => r.date,
              show: (r) => shortDate(r.date),
            },
            { key: "kind", label: "Type", text: true, value: (r) => r.kind },
            {
              key: "clubs",
              label: "Clubs",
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
            { key: "text", label: "Details", text: true, value: (r) => r.text },
          ]}
        />
      )}
    </main>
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
  const verdict = judge(l, clean);
  const some = clean.players.flat().length + clean.picks.flat().length > 0;
  const [tip, setTip] = useState("");
  const filters = [usePosition("Trade home"), usePosition("Trade away")];
  const [find, setFind] = useState(["", ""]);
  /** The player under the pointer, whose card is shown */
  const [seen, setSeen] = useState("");
  const shown =
    l.players[
      clean.players.flat().includes(seen)
        ? seen
        : (clean.players[1].at(-1) ?? clean.players[0].at(-1) ?? seen)
    ];
  /** Before a player is chosen, the best one they have */
  const best = roster(l, clean.clubs[1]).sort((a, b) => overall(b) - overall(a))[0];
  const [more, setMore] = useState<More[]>([usual, usual]);
  const refine = (i: 0 | 1, v: Partial<More>) =>
    setMore((m) => m.map((x, k) => (k === i ? { ...x, ...v } : x)));
  const [kind, setKind] = useState<Kind[]>(["Everything", "Everything"]);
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
      cap = payroll(l, club.id);
    const category = kind[i],
      rival = rivalOf(l, club.id);
    const { rows: pickRows, years } = draftInventory(l, club.id);
    const eligible = (p: Player) =>
      atPosition(p, filters[i].value) &&
      ageFits(more[i].age, ageOf(l, p)) &&
      dealFits(more[i].deal, p) &&
      matches(p.name, find[i]) &&
      (category === "Everything" ||
        p.status ===
          { Roster: "club", Affiliate: "minors", "Unsigned rights": "rights", Picks: "" }[
            category
          ]);
    const list = Object.values(l.players)
      .filter(
        (p) =>
          p.clubId === club.id &&
          ["club", "minors", "rights"].includes(p.status) &&
          (clean.players[i].includes(p.id) || eligible(p)),
      )
      .sort((a, b) => inOrder(l, more[i].by, a, b) || overall(b) - overall(a));
    const matchesCount = list.filter(eligible).length;
    return (
      <section key={i} className="fx-panel">
        <header>
          <Crest club={club} size={64} />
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
            {club.plan}. {money(cap.space)} space, {cap.count} players
            {rival && `. ${rivalText(rival)}.`}
          </span>
        </header>
        <div className="fx-actions">
          <input
            type="search"
            aria-label={`Search ${clubName(club)}`}
            placeholder="Search"
            value={find[i]}
            onChange={(e) => setFind(i ? [find[0], e.target.value] : [e.target.value, find[1]])}
          />
          <Pick
            label={`Show for ${clubName(club)}`}
            hide
            value={kind[i]}
            list={kinds}
            onChange={(v) => setKind(i ? [kind[0], v] : [v, kind[1]])}
          />
          {kind[i] !== "Picks" && (
            <>
              <PositionPick {...filters[i]} compact label={"Position for " + clubName(club)} />
              <small aria-live="polite">
                {matchesCount} {matchesCount === 1 ? "player" : "players"}
              </small>
            </>
          )}
          {kind[i] !== "Picks" && (
            <>
              <Pick
                label={`Age for ${clubName(club)}`}
                hide
                value={more[i].age}
                list={ages}
                onChange={(age) => refine(i, { age })}
              />
              <Pick
                label={`Contract for ${clubName(club)}`}
                hide
                value={more[i].deal}
                list={deals}
                onChange={(deal) => refine(i, { deal })}
              />
              <Pick
                label={`Order for ${clubName(club)}`}
                hide
                value={more[i].by}
                list={orders}
                onChange={(by) => refine(i, { by })}
              />
            </>
          )}
        </div>
        <div
          className="fx-assets fx-panel-body"
          tabIndex={0}
          role="group"
          aria-label={`${clubName(club)} players and picks`}
        >
          {!list.length && category !== "Picks" && <Empty>Nobody fits these filters.</Empty>}
          {list.map((p) => (
            <label
              key={p.id}
              title={dealText(l, p)}
              onMouseEnter={() => !clean.players.flat().length && setSeen(p.id)}
              onFocus={() => setSeen(p.id)}
            >
              <input
                type="checkbox"
                checked={clean.players[i].includes(p.id)}
                onChange={() => toggle("players", i, p.id)}
              />
              <Rating v={overall(p)} />
              <Badge l={l} p={p} size="big" />
              <span>{p.name}</span>
              <em
                title={`Where ${p.name} would rank by overall at ${clubName(clubOf(l, clean.clubs[1 - i]))}. It is not a trade value.`}
              >
                {roleAt(l, p, clean.clubs[1 - i]).text}
              </em>
              <small>
                {listedPositions(p)}, {ageOf(l, p)}
                {p.contract ? `, ${money(hit(p))} × ${p.contract.years}` : ", unsigned"}
                {p.request
                  ? ", wants a trade"
                  : clauseStops(l, p, clean.clubs[1 - i])
                    ? ", must agree"
                    : p.status === "minors"
                      ? ", affiliate"
                      : ""}
              </small>
            </label>
          ))}
          {category === "Picks" && <p className="fx-muted">Drafts on file: {years.join(", ")}</p>}
          {pickRows
            .filter(
              ({ k, label, reason }) =>
                clean.picks[i].includes(k.id) ||
                ((category === "Picks" ||
                  (category === "Everything" && !reason && filters[i].value === "All")) &&
                  matches(label + " " + reason, find[i])),
            )
            .map(({ k, label, reason }) => (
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
        <section className="fx-panel fx-verdict-box">
          <h2>Proposal</h2>
          <div className="fx-panel-body fx-verdict">
            <Terms l={l} d={clean} onChange={onChange} />
            {!some && (
              <Empty>
                Choose players and picks on both sides. The words beside a name say where the player
                would rank at the other club.
              </Empty>
            )}
            {some && (
              <>
                <div className="fx-interest">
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
                  <span>{verdict.text}</span>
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
              disabled={!verdict.ok}
              onClick={() => {
                if (act((x) => trade(x, clean), "Trade completed."))
                  onChange(freshDeal(l, clean.clubs[1]));
              }}
            >
              Complete trade
            </button>
            {!verdict.ok && some && <span className="fx-why">{verdict.text}</span>}
            <button
              disabled={!some || verdict.ok || verdict.problems.length > 0}
              onClick={() => {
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
            <button disabled={!some} onClick={() => onChange(freshDeal(l, clean.clubs[1]))}>
              Clear
            </button>
          </div>
        </section>
        {(shown ?? best) && <Spotlight l={l} p={shown ?? best} />}
      </div>
      {side(1)}
    </div>
  );
}
const ages = ["Any age", "23 or younger", "24 to 29", "30 or older"] as const;
const deals = ["Any contract", "Last year", "Two years or more", "Unsigned"] as const;
const orders = ["Best first", "Youngest first", "Cheapest first", "Most expensive first"] as const;
type More = {
  age: (typeof ages)[number];
  deal: (typeof deals)[number];
  by: (typeof orders)[number];
};
const usual: More = { age: "Any age", deal: "Any contract", by: "Best first" };
const ageFits = (pick: More["age"], age: number) =>
  pick === "Any age" ||
  (pick === "23 or younger"
    ? age <= 23
    : pick === "30 or older"
      ? age >= 30
      : age > 23 && age < 30);
const dealFits = (pick: More["deal"], p: Player) =>
  pick === "Any contract" ||
  (pick === "Unsigned"
    ? !p.contract
    : !!p.contract && (pick === "Last year" ? p.contract.years === 1 : p.contract.years > 1));
const inOrder = (l: League, by: More["by"], a: Player, b: Player) =>
  by === "Youngest first"
    ? ageOf(l, a) - ageOf(l, b)
    : by === "Best first"
      ? 0
      : (hit(a) - hit(b)) * (by === "Cheapest first" ? 1 : -1);
const kinds = ["Everything", "Roster", "Affiliate", "Unsigned rights", "Picks"] as const;
type Kind = (typeof kinds)[number];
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
          <span>
            {to === "club" ? "Call up" : "Send down"} {l.players[id].name}
          </span>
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
            They {m.to === "club" ? "call up" : "send down"} {l.players[m.id].name}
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
function Exposed({ l }: { l: League }) {
  const list = roster(l, l.user)
    .filter((p) => needsWaivers(l, p))
    .sort((a, b) => overall(a) - overall(b));
  return (
    <>
      <p className="fx-muted">
        These players have to clear waivers when you send them down. The lowest rated come first.
      </p>
      {list.length ? (
        <div className="fx-tiles">
          <PlayerList l={l} list={list} about={(p) => `${p.position}, ${dealText(l, p)}`} />
        </div>
      ) : (
        <Empty>Everyone on your roster can go down without waivers.</Empty>
      )}
    </>
  );
}
function Wire({ l }: { l: League }) {
  const list = l.moves.filter((m) => m.kind === "Waivers").slice(0, 30);
  if (!list.length) return <Empty>Nobody has been on waivers yet.</Empty>;
  return (
    <ul className="fx-list">
      {list.map((m, i) => (
        <li key={i}>
          <time className="fx-muted" dateTime={m.date}>
            {shortDate(m.date)}
          </time>
          <Crest club={clubOf(l, m.clubs.at(-1)!)} size={30} />
          <span>{m.text}</span>
        </li>
      ))}
    </ul>
  );
}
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
                  {p.name}, {p.position}, {overall(p)}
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
  const rows = tradeBlock(l);
  type R = (typeof rows)[number];
  return (
    <PositionTable<R>
      label="Players clubs would trade"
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
              <button className="fx-name" onClick={() => openPlayer(id)}>
                {l.players[id].name}, {l.players[id].position}, {overall(l.players[id])}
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
  if (!l.offers.length)
    return (
      <Panel title="Offers to you">
        <Empty>No offers right now. Other clubs call when they want one of your players.</Empty>
      </Panel>
    );
  const drop = (d: Deal) => use({ ...l, offers: l.offers.filter((o) => o.id !== d.id) });
  return (
    <Panel title="Offers to you">
      <div className="fx-offers">
        {l.offers.map((d) => {
          const v = judge(l, d);
          return (
            <section key={d.id}>
              <h2>
                <Crest club={clubOf(l, d.clubs[0])} size={30} /> {clubName(clubOf(l, d.clubs[0]))}
              </h2>
              <span className="fx-muted">Received {shortDate(d.date)}</span>
              <Terms l={l} d={d} />
              <Room l={l} d={d} />
              {v.problems.map((x) => (
                <p key={x} className="fx-alert">
                  {x}
                </p>
              ))}
              {v.problems.length > 0 && v.fixes.length > 0 && (
                <p className="fx-muted">Use Change it to add the roster move or ask the player.</p>
              )}
              <div className="fx-actions">
                <button
                  className="primary"
                  disabled={v.problems.length > 0}
                  onClick={() => act((x) => trade(x, d, false), "Trade completed.")}
                >
                  Accept
                </button>
                <button onClick={() => onCounter(d)}>Change it</button>
                <button onClick={() => drop(d)}>Decline</button>
              </div>
            </section>
          );
        })}
      </div>
    </Panel>
  );
}
function FreeAgents({ l }: { l: League }) {
  const pos = usePosition("Free agents");
  const rows = Object.values(l.players)
    .filter((p) => p.status === "free" && atPosition(p, pos.value))
    .map((p) => ({ p, ask: talksWith(l, p).demand }));
  type R = (typeof rows)[number];
  return (
    <div className="fx-fill">
      <div className="fx-actions">
        <PositionPick {...pos} />
        <span aria-live="polite">
          {rows.length} {rows.length === 1 ? "player" : "players"}
        </span>
      </div>
      <Table<R>
        label="Free agents"
        rows={rows}
        id={(r) => r.p.id}
        sort={{ key: "ovr", dir: -1 }}
        cols={[
          nameCol(l),
          ...basicCols<R>(l),
          potentialCol(l),
          {
            key: "ask",
            label: "Asking",
            value: (r) => r.ask.salary,
            show: (r) => money(r.ask.salary),
          },
          { key: "yrs", label: "Years", value: (r) => r.ask.years },
          {
            key: "go",
            label: "",
            value: () => null,
            show: (r) => <TalkButton l={l} p={r.p} />,
          },
        ]}
      />
    </div>
  );
}
