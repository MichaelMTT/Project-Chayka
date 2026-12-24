import { useMemo, useState } from "react";
import { Avatar, Crest } from "./Artwork";
import { Clause } from "./Abilities";
import { Transaction } from "./Transaction";
import { cash, matches, pos } from "../models/format";
import { useFlip } from "../state/motion";
import { ageOn, clauseNow, clubPayroll, findOffers, judge, nhlClubs, pickValue, playerValue, signedBy, sweetener, type Pick, type Side, type Verdict } from "../models/frontOffice.mjs";
import type { Player, Props } from "../types";

const headline = { accept: "Deal accepted", close: "Close to a deal", decline: "Offer declined" };
type Basket = { players: number[]; picks: number[] };
const empty = (): Basket => ({ players: [], picks: [] });

export function TradeCenter({ d, open }: Props) {
  const home = d.controlledTeam!;
  const clubs = useMemo(() => nhlClubs(d).filter((id) => id !== home), [d, home]);
  const [away, choose] = useState(clubs[0]);
  const [baskets, set] = useState<[Basket, Basket]>([empty(), empty()]);
  const [answer, reply] = useState<Verdict>();
  const [offers, list] = useState<ReturnType<typeof findOffers>>();
  const [force, setForce] = useState(false);
  const [note, tell] = useState("");
  const [table, capture] = useFlip<HTMLDivElement>();
  const sides = [home, away].map((club, i): Side => ({
    club,
    players: baskets[i].players.map((id) => d.players.find((p) => p.offset === id)!),
    picks: baskets[i].picks.map((row) => d.office.picks.find((p) => p.row === row)!),
  }));
  const [mine, theirs] = sides;
  const verdict = useMemo(() => judge(d, mine, theirs), [d, away, baskets]);
  function update(next: [Basket, Basket]) {
    capture();
    set(next);
    reply(undefined);
    setForce(false);
    list(undefined);
    tell("");
  }
  function toggle(side: number, kind: keyof Basket, id: number) {
    const basket = baskets[side], has = basket[kind].includes(id);
    if (!has && basket.players.length + basket.picks.length >= 5) return tell("Each club can send up to five assets.");
    const next = [...baskets] as [Basket, Basket];
    next[side] = { ...basket, [kind]: has ? basket[kind].filter((x) => x !== id) : [...basket[kind], id] };
    update(next);
  }
  function partner(id: number) {
    choose(id);
    update([baskets[0], empty()]);
  }
  if (away === undefined) return <p>No NHL clubs were found in this save.</p>;
  const ready = mine.players.length + theirs.players.length > 0 && verdict.incoming.length > 0 && verdict.outgoing.length > 0;
  const lead = mine.players[0] ?? theirs.players[0];
  const scale = Math.max(100, verdict.receives, verdict.gives);
  return (
    <div className="trade-center" ref={table}>
      <AssetList key={"h" + home} d={d} club={home} basket={baskets[0]} toggle={(k, id) => toggle(0, k, id)} />
      <section className="trade-table" aria-label="Trade proposal">
        <div className="trade-clubs">
          <div><Crest d={d} team={home} /><strong>{d.teams[home]}</strong></div>
          <div><Crest d={d} team={away} />
            <select aria-label="Trading partner" value={away} onChange={(e) => partner(Number(e.target.value))}>
              {clubs.map((id) => <option key={id} value={id}>{d.teams[id]}</option>)}
            </select></div>
        </div>
        <div className="trade-baskets">
          {sides.map((side, i) => {
            const lines = i ? verdict.outgoing : verdict.incoming;
            return <div key={i}>
              <h3>{i ? "You receive" : "You send"}</h3>
              <ul>
                {side.players.map((p, n) => <li key={p.offset} data-flip={"p" + p.offset}>
                  <button className="trade-asset" onClick={() => open(p)}><Avatar p={p} />
                    <span><strong>{p.name} <Clause code={clauseNow(p)} /></strong><small>{pos(p)}, {p.bio.overall ?? "—"} OVR, {cash(p.salary)} for {p.term} yr{lines[n]?.note ? `. ${lines[n].note}` : ""}</small></span>
                    <b>{lines[n]?.points.toFixed(1)}</b></button>
                  <button aria-label={"Remove " + p.name} onClick={() => toggle(i, "players", p.offset)}>×</button>
                </li>)}
                {side.picks.map((p, n) => <li key={p.row} data-flip={"r" + p.row}>
                  <span className="trade-asset"><span className="pick-badge">R{p.round}</span><span><strong>{p.year} round {p.round}</strong><small>{p.original === side.club ? "Own pick" : "From " + d.teams[p.original]}</small></span>
                    <b>{lines[side.players.length + n]?.points.toFixed(1)}</b></span>
                  <button aria-label={`Remove ${p.year} round ${p.round}`} onClick={() => toggle(i, "picks", p.row)}>×</button>
                </li>)}
                {!side.players.length && !side.picks.length && <li className="trade-empty">Pick players or draft picks from the {i ? "right" : "left"} list.</li>}
              </ul>
              <div className="value-meter"><i style={{ width: `${Math.min(100, ((i ? verdict.gives : verdict.receives) / scale) * 100)}%` }} /></div>
              <p className="trade-total">Trade value <b>{(i ? verdict.gives : verdict.receives).toFixed(1)}</b></p>
            </div>;
          })}
        </div>
        <div className="trade-actions">
          <button className="primary" disabled={!ready} onClick={() => { list(undefined); reply(verdict); }}>Propose trade</button>
          <button disabled={!verdict.outgoing.length || verdict.outcome === "accept"} onClick={() => {
            const extra = sweetener(d, mine, theirs);
            if (!extra || baskets[0].players.length + baskets[0].picks.length + extra.players.length + extra.picks.length > 5)
              return tell("No one or two extra assets from your club would settle this deal.");
            update([{ players: [...baskets[0].players, ...extra.players.map((p) => p.offset)], picks: [...baskets[0].picks, ...extra.picks.map((p) => p.row)] }, baskets[1]]);
            tell("Added " + [...extra.players.map((p) => p.name), ...extra.picks.map((p) => `${p.year} round ${p.round}`)].join(" and ") + ".");
          }}>Ask what it takes</button>
          <button disabled={!verdict.incoming.length} onClick={() => { reply(undefined); list(findOffers(d, mine, clubs)); }}>Find offers</button>
          <button disabled={!baskets.some((b) => b.players.length + b.picks.length)} onClick={() => update([empty(), empty()])}>Clear</button>
        </div>
        {note && <p role="status">{note}</p>}
        <div className="trade-result">
          {offers ? <Offers offers={offers} d={d} pick={(club, player) => { choose(club); update([baskets[0], { players: [player.offset], picks: [] }]); }} />
            : answer ? <div className="trade-answer" data-outcome={answer.outcome} role="status">
              <h2>{headline[answer.outcome]}</h2>
              {answer.reasons.map((r) => <p key={r}>{r}</p>)}
              {answer.warnings.map((r) => <p key={r} className="trade-warning">{r}</p>)}
              {(answer.outcome === "accept" || force)
                ? <Transaction key={JSON.stringify(baskets)} d={d} target={lead} label="Review and sign the trade" request={{ trade: {
                    clubs: [home, away], players: [baskets[0].players, baskets[1].players], picks: [baskets[0].picks, baskets[1].picks] } }} />
                : <button onClick={() => setForce(true)}>Force this trade as commissioner</button>}
            </div> : <Payroll d={d} sides={sides} />}
        </div>
      </section>
      <AssetList key={"a" + away} d={d} club={away} basket={baskets[1]} toggle={(k, id) => toggle(1, k, id)} />
    </div>
  );
}

function Payroll({ d, sides }: { d: Props["d"]; sides: Side[] }) {
  const cap = d.overview.cap;
  return <div className="trade-payroll">
    <table><thead><tr><th>Club</th><th>NHL payroll</th><th>After trade</th><th>Cap space after</th></tr></thead>
      <tbody>{sides.map((s, i) => {
        const pay = (side: Side) => side.players.filter((p) => p.team === side.club).reduce((n, p) => n + p.salary, 0);
        const before = clubPayroll(d, s.club), after = before - pay(s) + pay(sides[1 - i]);
        return <tr key={s.club}><td>{d.teams[s.club]}</td><td>{cash(before)}</td><td>{cash(after)}</td><td data-over={!!cap && after > cap}>{cap ? cash(cap - after) : "—"}</td></tr>;
      })}</tbody></table>
    <p>Trade value is a Blue Line estimate fitted to the bars NHL 27 shows on its own trade screen. Payroll counts NHL salaries only, without retention or injured reserve relief.</p>
  </div>;
}

function Offers({ offers, d, pick }: { offers: ReturnType<typeof findOffers>; d: Props["d"]; pick: (club: number, p: Player) => void }) {
  return <div className="trade-offers"><h2>Offers from around the league</h2>
    {!offers.length && <p>No club offers a fair one-for-one return. Add or remove an asset and try again.</p>}
    {offers.slice(0, 8).map((o) => <button key={o.club} onClick={() => pick(o.club, o.player)}>
      <Crest d={d} team={o.club} /><Avatar p={o.player} /><span><strong>{o.player.name}</strong><small>{d.teams[o.club]}, {pos(o.player)}, {o.player.bio.overall} OVR, {cash(o.player.salary)}</small></span><b>{o.verdict.gives.toFixed(1)}</b>
    </button>)}
  </div>;
}

function AssetList({ d, club, basket, toggle }: { d: Props["d"]; club: number; basket: Basket; toggle: (kind: keyof Basket, id: number) => void }) {
  const [tab, show] = useState<"NHL" | "Minors" | "Picks">("NHL");
  const [q, search] = useState("");
  const players = useMemo(() => signedBy(d, club).map((p) => ({ p, value: playerValue(p, d) ?? 0 })).sort((a, b) => b.value - a.value), [d, club]);
  const picks = d.office.picks.filter((p) => p.owner === club).sort((a, b) => a.year - b.year || a.round - b.round);
  const block = new Set(d.office.block.filter((b) => b.team === club && b.kind === "offers").map((b) => b.playerId));
  const rows = players.filter(({ p }) => (p.team === club) === (tab === "NHL") && matches(p.name, q));
  return <section className="asset-list" aria-label={d.teams[club] + " assets"}>
    <div className="asset-heading"><div className="segmented" role="group" aria-label="Asset type">
      {(["NHL", "Minors", "Picks"] as const).map((t) => <button key={t} aria-pressed={tab === t} onClick={() => show(t)}>{t}</button>)}</div>
      {tab !== "Picks" && <input type="search" placeholder="Find a player" aria-label={"Find a player on " + d.teams[club]} value={q} onChange={(e) => search(e.target.value)} />}</div>
    <div className="asset-rows">
      {tab === "Picks" ? picks.map((p: Pick) => <button key={p.row} data-flip-from={"r" + p.row} aria-pressed={basket.picks.includes(p.row)} onClick={() => toggle("picks", p.row)}>
        <span className="pick-badge">R{p.round}</span><span><strong>{p.year} round {p.round}</strong><small>{p.original === club ? "Own pick" : "From " + d.teams[p.original]}</small></span><Meter value={pickValue(p, d.overview.year ?? 0)} />
      </button>) : rows.map(({ p, value }) => <button key={p.offset} data-flip-from={"p" + p.offset} aria-pressed={basket.players.includes(p.offset)} onClick={() => toggle("players", p.offset)}>
        <Avatar p={p} /><span><strong>{p.name} <Clause code={clauseNow(p)} /></strong><small>{pos(p)}, {p.bio.overall ?? "—"} OVR, age {ageOn(p, d) ?? "—"}{block.has(p.playerId) ? ", on the block" : ""}{p.injury ? ", injured" : ""}</small></span><Meter value={value} />
      </button>)}
      {tab !== "Picks" && !rows.length && <p>No matching players.</p>}
      {tab === "Picks" && !picks.length && <p>This club owns no picks.</p>}
    </div>
  </section>;
}
const Meter = ({ value }: { value: number }) => <span className="asset-value" title={"Trade value " + value}><i><i style={{ width: Math.min(100, value) + "%" }} /></i><b>{value.toFixed(0)}</b></span>;
