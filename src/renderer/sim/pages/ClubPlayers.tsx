import { useMemo, type CSSProperties } from "react";
import { isTryout, mainOf } from "../franchise/affiliate.mts";
import { clubName, clubOf, money, roster, shortDate } from "../franchise/core.mts";
import { payroll, publicTradeBlock } from "../franchise/market.mts";
import { recordText } from "../franchise/records.mts";
import { rivalOf, rivalText, tradesWith } from "../franchise/rivals.mts";
import { playerOf } from "../franchise/secondCareers.mts";
import type { League } from "../franchise/types.mts";
import { basicCols, dealCols, nameCol, skaterCols } from "../ui/bits";
import { Crest, Pick, StaffFace } from "../ui/parts";
import { clubKey, keep, useFranchise } from "../ui/store";
import { byAge, byContract, byHit, byPosition, clubsOf } from "../franchise/filters.mts";
import { FilterTable, nameOfRow } from "../ui/Filters";
import { rowOf } from "./text";

/** Any club's roster, for scouting opponents and trades. */
export function Players({ l }: { l: League }) {
  const chosen = useFranchise((s) => s.tab[clubKey]);
  const id = (l.clubs.find((c) => c.id === chosen) ?? l.clubs.find((c) => c.id !== l.user)!).id;
  const coach = l.staff.find((s) => s.clubId === id && s.role === "Head coach");
  const rival = rivalOf(l, id),
    past = tradesWith(l, id),
    last = past.at(-1)?.date;
  const club = clubOf(l, id),
    main = mainOf(l),
    cap = payroll(main, id),
    row = rowOf(l, id);
  const rows = roster(l, id)
    .filter((p) => !isTryout(p.id))
    .map((p) => ({ p, s: l.stats[p.id] }));
  type R = (typeof rows)[number];
  const offered = useMemo(() => new Set(publicTradeBlock(main).map((x) => x.p.id)), [l]);
  return (
    <div className="fx-fill">
      <div className="fx-champion fx-clubhead" style={{ "--spot": club.field } as CSSProperties}>
        <Crest club={club} size={110} />
        <div>
          <Pick
            label="Team"
            hide
            value={id}
            list={clubsOf(l).map((c) => c.id)}
            names={Object.fromEntries(l.clubs.map((c) => [c.id, clubName(c)]))}
            onChange={(v) => keep(clubKey, v)}
          />
          <span>
            {recordText(row)}, {row.pts} points. {club.division}.{" "}
            <span className="fx-muted">
              {l.level
                ? `Affiliate of the ${clubName(clubOf(main, id))}`
                : `Team direction: ${club.plan} · ${money(cap.space)} cap space`}
            </span>
          </span>
          {coach && !l.level && (
            <span>
              Head coach {coach.name}, rated {coach.rating}
            </span>
          )}
          {rival && !l.level && (
            <span>
              {rivalText(rival)}.{" "}
              {last &&
                `${past.length} trade${past.length > 1 ? "s" : ""} with you, the last on ${shortDate(last)} ${last.slice(0, 4)}.`}
            </span>
          )}
        </div>
        {coach && !l.level && <StaffFace s={coach} p={playerOf(l, coach)} size={110} />}
      </div>
      <FilterTable<R>
        scope="Club players"
        kit={{
          search: nameOfRow,
          facets: [byPosition(), byAge(l), byHit(), byContract()],
          quick: [
            {
              key: "block",
              name: "Possible targets",
              title: "Possible targets based on public evidence",
              fits: (r) => offered.has(r.p.id),
            },
          ],
        }}
        label={clubName(club)}
        rows={rows}
        id={(r) => r.p.id}
        sort={{ key: "ovr", dir: -1 }}
        cols={[
          nameCol(l),
          ...basicCols<R>(l),
          ...dealCols<R>(),
          ...skaterCols<R>().filter(
            (c) => !["sp", "xg", "drawn", "blocks", "hits"].includes(c.key),
          ),
        ]}
      />
    </div>
  );
}
