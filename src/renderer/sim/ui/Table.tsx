import { useState, type ReactNode } from "react";
import { useSort, type Column, type Sort } from "../../components/SortHeading";
import { Empty } from "./parts";

export type Col<T> = Column<T> & { show?: (row: T) => ReactNode };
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
}: {
  rows: T[];
  cols: Col<T>[];
  id: (row: T) => string;
  sort?: Sort;
  size?: number;
  selected?: (row: T) => boolean;
  empty?: string;
  label: string;
}) {
  const t = useSort(rows, cols, sort);
  const [page, setPage] = useState(0);
  const count = Math.max(1, Math.ceil(rows.length / size)),
    at = Math.min(page, count - 1);
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <>
      <div className="sheet fx-sheet" role="region" aria-label={label} tabIndex={0}>
        <table>
          <thead>
            <tr>{t.headings}</tr>
          </thead>
          <tbody>
            {t.rows.slice(at * size, (at + 1) * size).map((row) => (
              <tr key={id(row)} className={selected?.(row) ? "selected" : undefined}>
                {cols.map((c) => (
                  <td key={c.key} data-text={c.text}>
                    {c.show ? c.show(row) : (c.value(row) ?? "—")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {count > 1 && (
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
      )}
    </>
  );
}
