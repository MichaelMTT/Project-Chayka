import { useState } from "react";
import { Avatar } from "./Artwork";
import { LineBoards } from "./LineBoards";
import { Transaction } from "./Transaction";
import { savedLines, slotName, UNITS } from "../models/frontOffice.mjs";
import { useClubView } from "../state/clubView";
import { useFlip } from "../state/motion";
import type { Props } from "../types";

/** The lineup stored in the save. Click two places to swap them. */
export function SavedLines({ d, open }: Props) {
  const level = useClubView((s) => s.level);
  const team = level === "NHL" ? d.controlledTeam! : d.overview.affiliate ?? -1;
  return <Board key={team} d={d} open={open} team={team} />;
}
function Board({ d, open, team }: Props & { team: number }) {
  const saved = savedLines(d, team);
  const [draft, set] = useState<Record<string, number>>({});
  const [unit, show] = useState(0);
  const [held, hold] = useState<string | number>();
  const [board, capture] = useFlip<HTMLDivElement>();
  const lines = { ...saved, ...draft };
  const find = (id: number | undefined) => d.players.find((p) => p.playerId === id && p.team === team);
  if (!Object.keys(saved).length) return <p>No lineup is stored for this club.</p>;
  const placed = new Set(Object.entries(lines).filter(([s]) => /^(l\d|g\d)/.test(s)).map(([, id]) => id));
  const bench = d.players.filter((p) => p.team === team && p.statusCode === 0 && !placed.has(p.playerId)).sort((a, b) => (b.bio.overall ?? 0) - (a.bio.overall ?? 0));
  function put(changes: Record<string, number>) {
    const next = { ...draft, ...changes };
    for (const [slot, id] of Object.entries(next)) if (saved[slot] === id) delete next[slot];
    capture();
    set(next);
    hold(undefined);
  }
  function press(slot: string) {
    if (held === undefined) return hold(slot);
    if (typeof held === "number") return put({ [slot]: held });
    if (held === slot) return hold(undefined);
    put({ [slot]: lines[held], [held]: lines[slot] });
  }
  const carrier = find(Object.values(lines)[0]);
  const count = Object.keys(draft).length;
  return <div className="saved-lines" ref={board}>
    <div className="lines-head"><div className="segmented" role="group" aria-label="Unit">{UNITS.map((u, i) => <button key={u.title} aria-pressed={unit === i} onClick={() => { show(i); hold(undefined); }}>{u.title}</button>)}</div><LineBoards key={d.version} d={d} /></div>
    <p role="status">{held === undefined ? "Select a player, then the place to swap with." : `Moving ${find(typeof held === "number" ? held : lines[held])?.name ?? "player"}. Select where they should play.`}</p>
    <div className="lines-body">
      <div className="lines-units">{UNITS[unit].rows.filter((r) => r.slots.some((s) => lines[s])).map((row) => <div className="line-row" key={row.label}><h3>{row.label}</h3>
        {row.slots.map((slot) => { const p = find(lines[slot]); return <button key={slot} data-flip={p?.playerId} disabled={!p} aria-pressed={held === slot} data-changed={slot in draft} onClick={() => press(slot)} onDoubleClick={() => p && open(p)}>
          {p && <Avatar p={p} />}<span><small>{slotName(slot)}</small><strong>{p?.name ?? "Open"}</strong></span><b>{p?.bio.overall ?? ""}</b></button>; })}
      </div>)}</div>
      <section className="asset-list" aria-label="Not dressed"><div className="asset-heading"><h3>Not dressed</h3><span>{bench.length}</span></div><div className="asset-rows">
        {bench.map((p) => <button key={p.offset} data-flip={p.playerId} disabled={unit !== 0 || !!p.injury} aria-pressed={held === p.playerId} onClick={() => typeof held === "string" ? put({ [held]: p.playerId }) : hold(held === p.playerId ? undefined : p.playerId)}>
          <Avatar p={p} /><span><strong>{p.name}</strong><small>{p.position}{p.injury ? ", injured" : ""}</small></span><b>{p.bio.overall ?? "—"}</b></button>)}
        {!bench.length && <p>Everyone is dressed.</p>}</div></section>
    </div>
    {count > 0 && <div className="trade-actions"><button onClick={() => { capture(); set({}); hold(undefined); }}>Reset {count} change{count === 1 ? "" : "s"}</button>
      {carrier && <Transaction key={JSON.stringify(draft)} d={d} target={carrier} label="Review lineup changes" request={{ lines: { team, slots: draft } }}
        naming={(slot) => { const u = UNITS.flatMap((x) => x.rows.map((r) => ({ ...r, title: x.title }))).find((r) => r.slots.includes(slot)); return u ? `${u.title}, ${u.label} ${slotName(slot)}` : slot; }} />}</div>}
  </div>;
}
