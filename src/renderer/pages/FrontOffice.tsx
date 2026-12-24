import { useEffect, useRef, useState } from "react";
import { Avatar, Crest } from "../components/Artwork";
import { ExtensionTalks } from "../components/ExtensionTalks";
import { SavedLines } from "../components/SavedLines";
import { Scope } from "../components/Scope";
import { TradeCenter } from "../components/TradeCenter";
import { cash } from "../models/format";
import { nhlClubs } from "../models/frontOffice.mjs";
import type { Props } from "../types";

const views = ["Trades", "Extensions", "Lines", "Trading block", "Draft picks"] as const;
const writes = new Set<string>(["Trades", "Extensions", "Lines"]);

export function FrontOffice({ d, open }: Props) {
  const [view, show] = useState<(typeof views)[number]>("Trades");
  if (d.controlledTeam === null) return <main className="work">This save has no controlled club.</main>;
  return <main className="work viewport-workspace office-page">
    <div className="office-title"><h1>Front office</h1>{writes.has(view) && <Scope writes />}
      <div className="segmented" role="group" aria-label="Front office sections">{views.map((v) => <button key={v} aria-pressed={view === v} onClick={() => show(v)}>{v}</button>)}</div></div>
    {view === "Trades" && <TradeCenter d={d} open={open} />}
    {view === "Extensions" && <ExtensionTalks d={d} open={open} />}
    {view === "Lines" && <SavedLines d={d} open={open} />}
    {view === "Trading block" && <Block d={d} open={open} />}
    {view === "Draft picks" && <Picks d={d} />}
  </main>;
}
const groups: Record<string, string> = { F: "Forward", D: "Defenceman", G: "Goalie" };
function Block({ d, open }: Props) {
  const clubs = nhlClubs(d).filter((id) => d.office.block.some((b) => b.team === id));
  const [club, pick] = useState(d.controlledTeam! in d.teams && clubs.includes(d.controlledTeam!) ? d.controlledTeam! : clubs[0]);
  const list = useRef<HTMLDivElement>(null);
  // Scroll the list alone. scrollIntoView would move the page too.
  useEffect(() => {
    const box = list.current, row = box?.querySelector("[aria-pressed=true]");
    if (box && row) box.scrollTop += row.getBoundingClientRect().top - box.getBoundingClientRect().top - (box.clientHeight - row.clientHeight) / 2;
  }, []);
  const items = d.office.block.filter((b) => b.team === club);
  const describe = (b: (typeof items)[number]) => b.draft
    ? `${b.draft === 1 ? "Next" : "Following"} draft, round ${b.rounds ? [...new Set(b.rounds)].join(" to ") : "any"}`
    : `${groups[b.position ?? ""] ?? "Player"}${b.ages ? `, age ${b.ages[0]} to ${b.ages[1]}` : ""}`;
  return <div className="block-page">
    <div className="asset-list"><div className="asset-rows" ref={list}>{clubs.map((id) => <button key={id} aria-pressed={id === club} onClick={() => pick(id)}><Crest d={d} team={id} /><strong>{d.teams[id]}</strong></button>)}</div></div>
    <section><h2>Available</h2>{items.filter((b) => b.kind === "offers").map((b, i) => {
      const p = d.players.find((x) => x.playerId === b.playerId && x.owner === club);
      return p ? <button className="block-row" key={i} onClick={() => open(p)}><Avatar p={p} /><span><strong>{p.name}</strong><small>{p.position}, {p.bio.overall ?? "—"} OVR, {cash(p.salary)} for {p.term} yr</small></span></button>
        : b.pick ? <div className="block-row" key={i}><span className="pick-badge">R{b.pick[1]}</span><span><strong>Round {b.pick[1]} pick</strong><small>{b.pick[0] === 1 ? "Next draft" : "Following draft"}</small></span></div> : null;
    })}</section>
    <section><h2>Looking for</h2>{items.filter((b) => b.kind === "wants").map((b, i) => <div className="block-row" key={i}><span><strong>{describe(b)}</strong><small>Worth about {(b.value / 10).toFixed(0)} trade value</small></span></div>)}
      {!items.some((b) => b.kind === "wants") && <p>No needs are listed.</p>}</section>
  </div>;
}
function Picks({ d }: { d: Props["d"] }) {
  const club = d.controlledTeam!;
  const years = [...new Set(d.office.picks.map((p) => p.year))].sort();
  const rounds = [...new Set(d.office.picks.map((p) => p.round))].sort();
  return <div className="picks-page"><table><thead><tr><th>Draft</th>{rounds.map((r) => <th key={r}>Round {r}</th>)}</tr></thead><tbody>
    {years.map((y) => <tr key={y}><th>{y}</th>{rounds.map((r) => { const own = d.office.picks.filter((p) => p.year === y && p.round === r && p.owner === club); const gone = d.office.picks.find((p) => p.year === y && p.round === r && p.original === club && p.owner !== club);
      return <td key={r}>{own.map((p) => <span className="pick-owned" key={p.row}><Crest d={d} team={p.original} />{p.original === club ? "Own" : d.teams[p.original]}</span>)}{gone && <span className="pick-gone"><Crest d={d} team={gone.owner} />Sent to {d.teams[gone.owner]}</span>}</td>; })}</tr>)}
  </tbody></table></div>;
}
