import { trackTable, restoreTable } from "./tableHistory.mts";
import {
  useLayoutEffect,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { affiliateView } from "../franchise/affiliate.mts";
import type { Player } from "../franchise/types.mts";
import { levelled } from "./pages.mts";
import { ClubSpotlight, Spotlight } from "./PlayerCard";
import { useSort, type Column, type Sort } from "./SortHeading";
import { Empty } from "./parts";
import { openClub, openPlayer, rememberPlayerOrder, useFranchise, useLevel } from "./store";

export type Col<T> = Column<T> & { show?: (row: T) => ReactNode };
type Subject = { player?: Player; club?: string };
/** Who a row is about, so that every list of players or clubs shows a card beside it */
function subject(row: unknown, players: Record<string, Player> | undefined): Subject {
  const r = row as {
    p?: Player;
    playerId?: string;
    clubId?: unknown;
    role?: string;
    c?: { id?: string };
  };
  if (r.p?.ratings) return { player: r.p };
  if (r.playerId && players?.[r.playerId]) return { player: players[r.playerId] };
  // Staff have a club too, but its card says nothing about them.
  if (r.role) return {};
  const club = typeof r.clubId === "string" ? r.clubId : r.c?.id;
  return club ? { club } : {};
}
/** The v2 sheet: sortable headings, a sticky first column and paging for long lists. */
export function Table<T>({
  rows,
  cols,
  id,
  sort,
  size = 50,
  selected,
  empty = "Nothing here.",
  label,
  wide,
  tight,
  keepPlayerOrder,
  onSelectRow,
  cut,
  filter,
}: {
  rows: T[];
  cols: Col<T>[];
  id: (row: T) => string;
  sort?: Sort;
  size?: number;
  selected?: (row: T) => boolean;
  empty?: ReactNode;
  label: string;
  /** The last row above a line, such as the last place in the playoffs. Only in the first order. */
  cut?: (row: T) => boolean;
  /** The filters in use. When they change, the list starts at its first page and its top. */
  filter?: string;
  /** Many columns: the card only shows in a very wide window */
  wide?: boolean;
  /** Many short columns: less room between them, so a row fits beside the card */
  tight?: boolean;
  /** Use this filter and sort for Previous and Next on the player page. */
  keepPlayerOrder?: boolean;
  onSelectRow?: (r: T) => void;
}) {
  const [place] = useState(() => {
    const saved = useFranchise.getState().restoring?.get(label);
    return saved?.filter === filter ? saved : undefined;
  });
  const t = useSort(rows, cols, place?.sort ?? sort);
  const l = useFranchise((s) => s.league);
  const level = useLevel(),
    farm = useFranchise((s) => levelled.includes(s.page)) && level === "AHL";
  const [page, setPage] = useState(place?.page ?? 0);
  const [lit, setLit] = useState(place?.lit ?? "");
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(wait.current), []);
  const box = useRef<HTMLDivElement>(null),
    filtered = useRef(filter);
  useLayoutEffect(() => {
    if (box.current) trackTable(box.current, { page, lit, filter, sort: t.sort });
  });
  useLayoutEffect(() => {
    if (box.current && place) restoreTable(box.current, place);
  }, [place]);
  // A column nobody can see is worse than no card: first the columns move together,
  // then the card goes, then the columns that night.css can spare.
  useLayoutEffect(() => {
    const el = box.current,
      stage = el?.closest<HTMLElement>(".fx-stage");
    if (!el || !stage) return;
    const cramped = () => el.scrollWidth > el.clientWidth + 1;
    const fit = () => {
      delete stage.dataset.full;
      delete el.dataset.fewer;
      if (!tight) delete el.dataset.tight;
      if (cramped()) el.dataset.tight = "true";
      if (cramped()) stage.dataset.full = "true";
      if (cramped()) el.dataset.fewer = "true";
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(stage);
    return () => watch.disconnect();
  }, [cols.length, rows, page, tight]);
  useEffect(() => {
    if (filtered.current === filter) return;
    filtered.current = filter;
    setPage(0);
    box.current?.scrollTo(0, 0);
  }, [filter]);
  const count = Math.max(1, Math.ceil(rows.length / size)),
    at = Math.min(page, count - 1);
  if (!rows.length) return <Empty>{empty}</Empty>;
  const shown = t.rows.slice(at * size, (at + 1) * size);
  const row = shown.find((r) => id(r) === lit) ?? shown[0];
  const about = l ? subject(row, l.players) : {};
  const card = about.player ?? about.club;
  /** A short wait, so the way to the card does not change it on every row it crosses */
  const point = (key: string) => {
    clearTimeout(wait.current);
    wait.current = setTimeout(() => {
      const state = useFranchise.getState();
      if (!state.player && !state.game && !document.activeElement?.closest("tbody tr[data-lit]"))
        setLit(key);
    }, 90);
  };
  const open = (e: MouseEvent, r: T) => {
    clearTimeout(wait.current);
    setLit(id(r));
    if ((e.target as Element).closest("button, a, input, select, label, .fx-sure")) return;
    if (getSelection()?.toString()) return;
    const to = subject(r, l?.players);
    if (to.player) openPlayer(to.player.id);
    else if (to.club) openClub(to.club);
  };
  const sheet = (
    <div
      className="sheet fx-sheet"
      ref={box}
      role="region"
      aria-label={label}
      data-tight={tight || undefined}
      tabIndex={0}
    >
      <table>
        <thead>
          <tr>{t.headings}</tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr
              key={id(r)}
              className={selected?.(r) ? "selected" : undefined}
              data-row={id(r)}
              data-review-id={keepPlayerOrder ? id(r) : undefined}
              data-cut={(!t.sort && cut?.(r)) || undefined}
              data-lit={(card && r === row) || undefined}
              data-opens={card || onSelectRow ? true : undefined}
              onMouseEnter={card ? () => point(id(r)) : undefined}
              onMouseLeave={() => clearTimeout(wait.current)}
              onFocus={card ? () => setLit(id(r)) : undefined}
              onClick={
                onSelectRow
                  ? (e) => {
                      if (
                        !(e.target as Element).closest("button, a, input, select, label") &&
                        !getSelection()?.toString()
                      )
                        onSelectRow(r);
                    }
                  : card
                    ? (e) => {
                        open(e, r);
                        if (keepPlayerOrder)
                          rememberPlayerOrder(id(r), t.rows.map(id), e.currentTarget, setLit);
                      }
                    : undefined
              }
            >
              {cols.map((c) => (
                <td key={c.key} data-col={c.key} data-text={c.text}>
                  {c.show ? c.show(r) : (c.value(r) ?? "—")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  const pages = count > 1 && (
    <div className="fx-pages">
      <button disabled={!at} onClick={() => setPage(at - 1)}>
        Previous
      </button>
      <span>
        Page {at + 1} of {count}, {rows.length} rows
      </span>
      <button disabled={at === count - 1} onClick={() => setPage(at + 1)}>
        Next
      </button>
    </div>
  );
  return (
    <div className="fx-stage" data-wide={wide || undefined}>
      <div data-alone={!card || undefined}>
        <div>
          {sheet}
          {pages}
        </div>
        {l && about.player && <Spotlight l={l} p={about.player} />}
        {l && about.club && !about.player && (
          <ClubSpotlight l={farm ? affiliateView(l) : l} id={about.club} />
        )}
      </div>
    </div>
  );
}
