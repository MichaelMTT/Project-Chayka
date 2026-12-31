import { useMemo, useState, type ReactNode } from "react";

type Value = string | number | boolean | null | undefined;
export type Column<T> = {
  key: string;
  label: ReactNode;
  value: (row: T) => Value;
  /** The heading only names the column, such as one with buttons */
  still?: boolean;
  title?: string;
  text?: boolean;
};
export type Sort = { key: string; dir: 1 | -1 };

/** Empty values stay last in both directions, and equal rows keep their order. */
export function sortRows<T>(rows: T[], value: ((row: T) => Value) | undefined, dir: number) {
  if (!value) return rows;
  const empty = (v: Value) => v == null || v === "";
  return [...rows].sort((a, b) => {
    const x = value(a),
      y = value(b);
    if (empty(x) || empty(y)) return Number(empty(x)) - Number(empty(y));
    return (typeof x === "string" ? x.localeCompare(String(y)) : Number(x) - Number(y)) * dir;
  });
}

/** Click-to-sort headings, shared by every table. Names start A to Z, numbers start high. */
export function useSort<T>(rows: T[], columns: Column<T>[], initial?: Sort) {
  const [sort, set] = useState<Sort | undefined>(initial);
  const column = columns.find((c) => c.key === sort?.key);
  const sorted = useMemo(
    () => sortRows(rows, column?.value, sort?.dir ?? 1),
    [rows, sort, columns.length],
  );
  function press(c: Column<T>) {
    const sample = rows.map(c.value).find((v) => v != null && v !== "");
    const first = typeof sample === "string" ? 1 : -1;
    set((old) => ({ key: c.key, dir: old?.key === c.key ? (old.dir === 1 ? -1 : 1) : first }));
  }
  const headings = columns.map((c) => (
    <Heading key={c.key} column={c} sort={sort} press={() => press(c)} />
  ));
  return { rows: sorted, sort, set, headings };
}

function Heading<T>({
  column: c,
  sort,
  press,
}: {
  column: Column<T>;
  sort?: Sort;
  press: () => void;
}) {
  const dir = sort?.key === c.key ? sort.dir : 0;
  return (
    <th
      scope="col"
      data-col={c.key}
      data-text={c.text}
      aria-label={c.label ? undefined : "Actions"}
      aria-sort={dir ? (dir === 1 ? "ascending" : "descending") : undefined}
    >
      {c.still
        ? c.label
        : c.label && (
            <button className="sort" title={c.title} data-dir={dir || undefined} onClick={press}>
              {c.label}
            </button>
          )}
    </th>
  );
}
