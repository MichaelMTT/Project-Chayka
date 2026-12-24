import { useState } from "react";
import { Avatar } from "./Artwork";
import { Abilities, Clause } from "./Abilities";
import { Transaction } from "./Transaction";
import { cash, pos } from "../models/format";
import { ageOn, answer, ask, canExtend, CLAUSES, type Offer } from "../models/frontOffice.mjs";
import type { League, Player, Props } from "../types";

type Turn = { who: "club" | "player"; text: string };
const offerText = (o: Offer) => `${cash(o.salary)} a year for ${o.term} year${o.term === 1 ? "" : "s"}`
  + (o.clauses.some(Boolean) ? `, with ${[...new Set(o.clauses.filter(Boolean))].map((c) => CLAUSES[c]).join(" and ")}` : "");
const memory = (d: League, p: Player) => `blue-talks-${d.version}-${p.playerId}`;

export function ExtensionTalks({ d, open }: Props) {
  const club = d.controlledTeam!;
  const players = d.players.filter((p) => p.owner === club && canExtend(p)).sort((a, b) => (b.bio.overall ?? 0) - (a.bio.overall ?? 0));
  const signed = d.players.filter((p) => p.owner === club && p.file.extension);
  const [id, pick] = useState(players[0]?.offset);
  const p = players.find((x) => x.offset === id) ?? players[0];
  return <div className="talks">
    <section className="asset-list" aria-label="Players in their final year">
      <div className="asset-heading"><h3>Final contract year</h3><span>{players.length}</span></div>
      <div className="asset-rows">
        {players.map((x) => { const a = ask(x, d); return <button key={x.offset} aria-pressed={x === p} onClick={() => pick(x.offset)}>
          <Avatar p={x} /><span><strong>{x.name}</strong><small>{pos(x)}, {x.bio.overall ?? "—"} OVR, age {ageOn(x, d) ?? "—"}</small></span><span className="asset-ask">{cash(a.salary)}<small>{a.term} yr</small></span></button>; })}
        {!players.length && <p>Nobody on this club is in the final year of a deal.</p>}
        {!!signed.length && <h3>Extensions already signed</h3>}
        {signed.map((x) => <button key={x.offset} onClick={() => open(x)}><Avatar p={x} /><span><strong>{x.name}</strong><small>{pos(x)}, {x.bio.overall ?? "—"} OVR</small></span><span className="asset-ask">{cash(x.file.extension!.salary)}<small>{x.file.extension!.term} yr</small></span></button>)}
      </div>
    </section>
    {p && <Talk key={p.offset} d={d} p={p} open={open} />}
  </div>;
}

function Talk({ d, p, open }: { d: League; p: Player; open: Props["open"] }) {
  const wants = ask(p, d);
  const start = p.file.talksLeft || 3;
  const [used, spend] = useState(() => Number(localStorage.getItem(memory(d, p)) || 0));
  const [offer, set] = useState<Offer>({ salary: wants.salary, term: wants.term, clauses: Array(wants.term).fill(0) });
  const [deal, agree] = useState<Offer>();
  const [turns, say] = useState<Turn[]>([{ who: "player", text: `I'm looking for ${cash(wants.salary)} a year over ${wants.term} year${wants.term === 1 ? "" : "s"}.` }]);
  const left = Math.max(0, start - used);
  const change = (next: Partial<Offer>) => { set({ ...offer, ...next }); agree(undefined); };
  function term(years: number) { change({ term: years, clauses: Array.from({ length: years }, (_, i) => offer.clauses[i] ?? 0) }); }
  function present() {
    const result = answer(p, d, offer);
    const cost = Math.min(left, result.cost);
    if (cost) { localStorage.setItem(memory(d, p), String(used + cost)); spend(used + cost); }
    const counter = result.counter && left - cost > 0 ? ` I'd sign for ${cash(result.counter.salary)} on those terms.` : left - cost <= 0 && result.outcome !== "accept" ? " We're done talking for now." : "";
    say([...turns, { who: "club", text: `We can offer ${offerText(offer)}.` }, { who: "player", text: result.line + counter }]);
    if (result.outcome === "accept") agree(offer);
    else if (result.counter && left - cost > 0) set(result.counter);
  }
  const valid = offer.salary % 5000 === 0 && offer.salary >= (d.overview.minimum ?? 5000) && offer.salary <= (d.overview.cap ?? 327675000);
  const m = p.file.morale;
  return <section className="talk" aria-label={"Contract talks with " + p.name}>
    <header className="talk-head"><Avatar p={p} large /><div><h2>{p.name}</h2><p>{pos(p)}, {p.bio.overall ?? "—"} OVR, age {ageOn(p, d) ?? "—"}. Earning {cash(p.salary)} this season. <Clause code={p.file.clauses[0]} /></p><Abilities p={p} /></div>
      <button onClick={() => open(p)}>Full profile</button></header>
    <div className="talk-body">
      <div className="talk-log" aria-live="polite">{turns.slice(-6).map((t, i) => <p key={turns.length + "-" + i} data-who={t.who}>{t.text}</p>)}</div>
      <aside className="talk-mood"><h3>Morale</h3>
        {m ? (["overall", "team", "individual", "teammates", "management"] as const).map((k) => <div key={k}><span>{{ overall: "Overall", team: "Team performance", individual: "Own performance", teammates: "Teammates", management: "Management" }[k]}</span><i><i style={{ width: m[k] + "%" }} /></i><b>{m[k]}</b></div>) : <p>Morale is not recorded.</p>}
        <p>{left} {left === 1 ? "talk" : "talks"} left</p></aside>
    </div>
    <div className="talk-offer">
      <label>Salary per year<input type="number" step={5000} min={d.overview.minimum ?? 5000} value={offer.salary || ""} onChange={(e) => change({ salary: Number(e.target.value) })} /></label>
      <label>Years<select value={offer.term} onChange={(e) => term(Number(e.target.value))}>{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n}>{n}</option>)}</select></label>
      <label>Same clause every year<select value={new Set(offer.clauses).size === 1 ? offer.clauses[0] : -1} onChange={(e) => change({ clauses: Array(offer.term).fill(Number(e.target.value)) })}>
        <option value={-1} disabled>Mixed</option>{CLAUSES.map((c, i) => <option key={c} value={i}>{c}</option>)}</select></label>
      <div className="talk-years">{offer.clauses.map((code, i) => <label key={i}>{d.overview.year ? `${d.overview.year + 1 + i}/${String(d.overview.year + 2 + i).slice(-2)}` : `Year ${i + 1}`}
        <select value={code} onChange={(e) => change({ clauses: offer.clauses.map((c, n) => n === i ? Number(e.target.value) : c) })}>{CLAUSES.map((c, n) => <option key={c} value={n}>{c}</option>)}</select></label>)}</div>
    </div>
    {!valid && <p role="alert">Use $5,000 steps between the league minimum and the cap.</p>}
    <div className="trade-actions">
      <button className="primary" disabled={!valid || !left || !!deal} onClick={present}>Present offer</button>
      <button disabled={!valid || !!deal} onClick={() => agree(offer)}>Sign without talks</button>
    </div>
    {deal && <Transaction d={d} target={p} label={`Review ${offerText(deal)}`} request={{ offer: deal }} />}
    <p className="fine-print">{wants.stored ? "The asking price comes from your save." : "This save holds no asking price, so Blue Line estimates one from overall and position."} The replies are a Blue Line calculation. Talks used here are remembered until the save changes.</p>
  </section>;
}
