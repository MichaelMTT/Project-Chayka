import { useState } from "react";
import { instructionChoices, type Instruction, type Lines } from "../engine/contract.mts";
import { clubOf } from "../franchise/core.mts";
import {
  forgetIce,
  iceLimits,
  iceOrders,
  iceRows,
  iceTimeOf,
  RECENT,
  situationMinutes,
  withShare,
} from "../franchise/iceTime.mts";
import type { Club, League } from "../franchise/types.mts";
import { Spotlight } from "../ui/PlayerCard";
import { Name } from "../ui/bits";
import { Grid, Panel } from "../ui/Layout";

export const mmss = (minutes: number) => {
  const s = Math.round(minutes * 60);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const names = {
  evenStrength: "Even strength",
  powerPlay: "Power play",
  penaltyKill: "Penalty kill",
} as const;
/** How the user's club shares its ice time, with the target and the actual minutes of everyone */
export function IceTime({
  l,
  lines,
  edit,
}: {
  l: League;
  lines: Lines;
  edit: (f: (c: Club) => void) => void;
}) {
  const [seen, setSeen] = useState("");
  const club = clubOf(l, l.user),
    now = iceTimeOf(club),
    rows = iceRows(l, club, lines);
  const change = (f: (c: Club) => void) =>
    edit((c) => {
      f(c);
      forgetIce(c);
    });
  const share = (
    name: string,
    value: number,
    limits: readonly number[],
    minutes: number,
    set: (v: number) => void,
  ) => (
    <div className="fx-share" key={name} role="group" aria-label={name}>
      <span>{name}</span>
      <button
        aria-label={`Less for ${name}`}
        disabled={value <= limits[0]}
        onClick={() => set(value - 2)}
      >
        −
      </button>
      <b>{mmss((value / 100) * minutes)}</b>
      <button
        aria-label={`More for ${name}`}
        disabled={value >= limits[1]}
        onClick={() => set(value + 2)}
      >
        +
      </button>
    </div>
  );
  const own =
    club.iceTime ||
    Object.values(club.instructions).some((o) =>
      iceOrders.some((k) => o[k] && o[k] !== "Team default"),
    );
  return (
    <>
      <div className="fx-actions">
        <button
          disabled={!own}
          onClick={() =>
            change((c) => {
              delete c.iceTime;
              for (const o of Object.values(c.instructions)) for (const k of iceOrders) delete o[k];
            })
          }
        >
          Use the usual split
        </button>
        <span className="fx-muted">
          Minutes are for an average game without overtime. A skater who plays more is more tired
          late in the game.
        </span>
      </div>
      <Grid cols="16rem minmax(0,1fr) 21.5rem">
        <Panel label="Shares">
          <div className="fx-shares fx-spread">
            <section>
              <h2>Lines at even strength</h2>
              {now.forwards.map((v, k) =>
                share(`Line ${k + 1}`, v, iceLimits.forwards, situationMinutes.even, (to) =>
                  change(
                    (c) =>
                      (c.iceTime = {
                        ...now,
                        forwards: withShare(now.forwards, k, to, iceLimits.forwards),
                      }),
                  ),
                ),
              )}
            </section>
            <section>
              <h2>Pairs at even strength</h2>
              {now.defence.map((v, k) =>
                share(`Pair ${k + 1}`, v, iceLimits.defence, situationMinutes.even, (to) =>
                  change(
                    (c) =>
                      (c.iceTime = {
                        ...now,
                        defence: withShare(now.defence, k, to, iceLimits.defence),
                      }),
                  ),
                ),
              )}
            </section>
            <section>
              <h2>Power play</h2>
              {share(
                "First unit",
                now.powerPlay,
                iceLimits.powerPlay,
                situationMinutes.powerPlay,
                (to) =>
                  change(
                    (c) =>
                      (c.iceTime = {
                        ...now,
                        powerPlay: Math.min(
                          iceLimits.powerPlay[1],
                          Math.max(iceLimits.powerPlay[0], to),
                        ),
                      }),
                  ),
              )}
              <p className="fx-muted">
                Second unit: {mmss((1 - now.powerPlay / 100) * situationMinutes.powerPlay)}
              </p>
            </section>
          </div>
        </Panel>
        <Panel label="Minutes of every skater">
          <table className="fx-table mx-instructions fx-spread">
            <thead>
              <tr>
                <th>Player</th>
                <th>Unit</th>
                {iceOrders.map((k) => (
                  <th key={k}>{names[k]}</th>
                ))}
                <th>Target</th>
                <th title={`Average of up to ${RECENT} games since the last change`}>Actual</th>
                <th>GP</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.p.id}
                  onMouseEnter={(e) => {
                    if (!e.currentTarget.parentElement?.contains(document.activeElement))
                      setSeen(r.p.id);
                  }}
                  onFocus={() => setSeen(r.p.id)}
                >
                  <td>
                    <Name l={l} p={r.p} />
                  </td>
                  <td>{r.unit}</td>
                  {iceOrders.map((k) => {
                    const value = club.instructions[r.p.id]?.[k] ?? "Team default";
                    return (
                      <td key={k}>
                        <select
                          aria-label={`${r.p.name}, ${names[k].toLowerCase()}`}
                          data-set={value !== "Team default" || undefined}
                          value={value}
                          onChange={(e) =>
                            change(
                              (c) =>
                                (c.instructions[r.p.id] = {
                                  ...c.instructions[r.p.id],
                                  [k]: e.target.value,
                                } as Instruction),
                            )
                          }
                        >
                          {instructionChoices[k].map((v) => (
                            <option key={v} value={v}>
                              {v === "Team default" ? "Normal" : v}
                            </option>
                          ))}
                        </select>
                      </td>
                    );
                  })}
                  <td>
                    <b>{mmss(r.target)}</b>
                  </td>
                  <td>{r.actual === null ? "—" : mmss(r.actual)}</td>
                  <td>{r.games}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
        <Spotlight l={l} p={l.players[seen] ?? rows[0].p} />
      </Grid>
    </>
  );
}
