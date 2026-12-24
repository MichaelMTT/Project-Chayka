import { LocalCommission } from "./LocalCommission";
import { ClubReport } from "./ClubReport";
import { nhlClubs } from "../models/frontOffice.mjs";
import { useMemo, useState } from "react";
import type { Props } from "../types";
import { depth, tradeDelta, keyOf, usd } from "../models/rosterModel.mjs";
export function TradeDesk({ d, open, club, expanded = false }: Props & { club?: number; expanded?: boolean }) {
  const home = club ?? d.controlledTeam!;
  const options = nhlClubs(d).filter((id) => id !== home);
  const [away, choose] = useState<number | undefined>(options[0]);
  const [selected, set] = useState<string[]>([]);
  const sides = useMemo(
    () =>
      [home, away].map((id) => {
        const records =
          id === undefined ? [] : depth(d, id).filter((r) => r.p.team === id);
        const pool = records
          .filter((r) => r.signed)
          .map((r) => r.p)
          .sort((a, b) => a.name.localeCompare(b.name));
        return {
          id,
          pool,
          duplicates: records.filter((r) => !r.unique).length,
          excluded: records.length - pool.length,
        };
      }),
    [d, home, away],
  );
  const picks = sides.map((side) =>
    side.pool.filter((p) => selected.includes(keyOf(p))),
  );
  return (
    <details className="clubTools" open={expanded || undefined}>
      <summary>Trade comparison · Local draft</summary>
      <p>
        Signed NHL roster players only. Assumes both clubs keep incoming players
        on the NHL roster at full annual salary in USD. Pick ownership,
        retention, clauses and eligibility unavailable. No acceptance
        prediction.
      </p>
      {!options.length ? (
        <p>No verified trading partners in this season.</p>
      ) : (
        <>
          <div className="clubFields">
            <label>
              Trading partner
              <select
                value={away}
                onChange={(e) => {
                  choose(Number(e.target.value));
                  set([]);
                }}
              >
                {options.map((id) => (
                  <option key={id} value={id}>
                    {d.teams[id]}
                  </option>
                ))}
              </select>
            </label>
            <button onClick={() => set([])}>Reset trade</button>
          </div>
          {sides.map(({ id, pool, duplicates, excluded }, i) => {
            const outgoing = picks[i],
              incoming = picks[1 - i],
              delta = tradeDelta(outgoing, incoming);
            return (
              <fieldset key={id}>
                <legend>{d.teams[id!]}</legend>
                <ClubReport
                  d={d}
                  open={open}
                  home={id === home}
                  before={pool}
                  after={[...pool.filter((p) => !outgoing.includes(p)), ...incoming]}
                />
                <p>
                  Eligible roster {pool.length} →{" "}
                  {pool.length - outgoing.length + incoming.length} · Estimated
                  cap change {delta === null ? "unknown salary" : usd(delta)} ·{" "}
                  {excluded} excluded
                </p>
                {!!duplicates && (
                  <p role="alert">
                    Duplicate ownership or identity · {duplicates} excluded
                  </p>
                )}
                <label>
                  Add player{" "}
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) set([...selected, e.target.value]);
                    }}
                  >
                    <option value="">Choose player</option>
                    {pool
                      .filter((p) => !selected.includes(keyOf(p)))
                      .map((p) => (
                        <option key={p.offset} value={keyOf(p)}>
                          {p.position} · {p.name} #{p.playerId || p.offset} ·{" "}
                          {p.salary > 0 ? usd(p.salary) : "Unknown salary"}
                        </option>
                      ))}
                  </select>
                </label>
                {outgoing.map((p) => (
                  <div className="clubFields" key={p.offset}>
                    <button onClick={() => open(p)}>
                      {p.name} #{p.playerId || p.offset}
                    </button>
                    <button
                      onClick={() =>
                        set(selected.filter((k) => k !== keyOf(p)))
                      }
                    >
                      Remove {p.name}
                    </button>
                  </div>
                ))}
              </fieldset>
            );
          })}
          {away != null && (
            <LocalCommission d={d} draft={{
              clubs: [home, away],
              assets: picks.map((side) => side.map((p) => p.playerId)),
            }} />
          )}
          <h3>Draft summary</h3>
          <div role="status">
            {picks.map((players, i) => (
              <p key={i}>
                {d.teams[sides[i].id!]} sends{" "}
                {players
                  .map((p) => p.name + " #" + (p.playerId || p.offset))
                  .join(", ") || "nothing"}
              </p>
            ))}
          </div>
        </>
      )}
    </details>
  );
}
