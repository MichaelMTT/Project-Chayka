import type { ReactNode } from "react";
import { ageOf } from "../franchise/core.mts";
import { clearlyBest, compareLimit, type Report } from "../franchise/scouting.mts";
import type { League, Player } from "../franchise/types.mts";
import { Empty } from "../ui/parts";
import { openPlayer } from "../ui/store";

export type Row = { p: Player; r: Report; rank: number; mine: number | null };
export const span = ([a, b]: [number, number]) => (a === b ? String(a) : a + "–" + b);
/** Where a range lies between 30 and 99, the lowest and highest a scout can report. */
const Range = ({ of: [a, b] }: { of: [number, number] }) => (
  <i className="fx-range" aria-hidden="true">
    <i style={{ left: ((a - 30) / 69) * 100 + "%", width: ((b - a) / 69) * 100 + "%" }} />
  </i>
);
/** Prospects side by side. It knows only what the scouts report, never the true ratings. */
export function ProspectCompare({
  l,
  rows,
  actions,
}: {
  l: League;
  rows: Row[];
  actions: (r: Row) => ReactNode;
}) {
  if (rows.length < 2)
    return (
      <Empty>
        {rows.length ? `${rows[0].p.name} is chosen. Choose one more prospect` : "Choose prospects"}{" "}
        with Compare on the Prospects or Shortlist tab. You can compare up to {compareLimit}.
      </Empty>
    );
  const ranged = (label: string, of: (r: Report) => [number, number]) => {
    const best = clearlyBest(rows.map((x) => of(x.r)));
    return (
      <tr>
        <th scope="row">{label}</th>
        {rows.map((x, i) => (
          <td key={x.p.id}>
            <b>{span(of(x.r))}</b>
            <Range of={of(x.r)} />
            {i === best && <span className="fx-ahead">Clearly highest</span>}
          </td>
        ))}
      </tr>
    );
  };
  const plain = (label: string, of: (x: Row) => ReactNode) => (
    <tr>
      <th scope="row">{label}</th>
      {rows.map((x) => (
        <td key={x.p.id}>{of(x)}</td>
      ))}
    </tr>
  );
  return (
    <>
      <p className="fx-muted">
        Ranges are your scouts' estimates. Where they overlap, your scouts cannot tell yet who is
        better.
      </p>
      <div className="fx-compare" role="region" aria-label="Prospect comparison" tabIndex={0}>
        <table className="fx-table">
          <thead>
            <tr>
              <td />
              {rows.map((x) => (
                <th key={x.p.id} scope="col">
                  <button className="fx-name" onClick={() => openPlayer(x.p.id)}>
                    {x.p.name}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ranged("Potential", (r) => r.ceiling)}
            {ranged("Overall now", (r) => r.now)}
            {plain("Scouted", (x) => x.r.known + "%")}
            {plain("Scouts' rank", (x) => x.rank)}
            {plain("My rank", (x) => x.mine ?? "—")}
            {plain("Position", (x) => x.p.position)}
            {plain("Shoots or catches", (x) => (x.p.shoots === "L" ? "Left" : "Right"))}
            {plain("Age", (x) => ageOf(l, x.p))}
            {plain("Nation", (x) => x.p.nation)}
            {plain("", actions)}
          </tbody>
        </table>
      </div>
    </>
  );
}
