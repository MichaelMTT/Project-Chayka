import { useState } from "react";
import { clubName, clubOf, money, roster } from "../franchise/core.mts";
import { payroll } from "../franchise/market.mts";
import { recordText } from "../franchise/records.mts";
import type { League } from "../franchise/types.mts";
import { basicCols, dealCols, nameCol, skaterCols } from "../ui/bits";
import { Crest, Pick } from "../ui/parts";
import { Table } from "../ui/Table";
import { rowOf } from "./text";

/** Any club's roster, for scouting opponents and trades. */
export function Players({ l }: { l: League }) {
  const [id, setId] = useState(l.clubs.find((c) => c.id !== l.user)!.id);
  const club = clubOf(l, id),
    cap = payroll(l, id),
    row = rowOf(l, id);
  const rows = roster(l, id).map((p) => ({ p, s: l.stats[p.id] }));
  type R = (typeof rows)[number];
  return (
    <>
      <div className="fx-champion">
        <Crest club={club} size={64} />
        <div>
          <Pick
            label="Club"
            hide
            value={id}
            list={l.clubs.map((c) => c.id)}
            names={Object.fromEntries(l.clubs.map((c) => [c.id, clubName(c)]))}
            onChange={setId}
          />
          <span>
            {recordText(row)}, {row.pts} points. {club.division}
          </span>
          <span className="fx-muted">
            {club.plan}. {money(cap.space)} cap space
          </span>
        </div>
      </div>
      <Table<R>
        label={clubName(club)}
        rows={rows}
        id={(r) => r.p.id}
        sort={{ key: "ovr", dir: -1 }}
        cols={[nameCol(l), ...basicCols<R>(l), ...dealCols<R>(), ...skaterCols<R>()]}
      />
    </>
  );
}
