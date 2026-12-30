import { Search, X } from "lucide-react";
import { useRef, type ComponentProps, type ReactNode } from "react";
import {
  byPosition,
  chosenIn,
  sift,
  type Kit,
  type Picked,
  type Sifted,
} from "../franchise/filters.mts";
import type { Player } from "../franchise/types.mts";
import { filterKey, keep, useFranchise } from "./store";
import { Table } from "./Table";

const read = (saved: string | undefined): Picked => {
  try {
    const v: unknown = JSON.parse(saved || "{}");
    return v && typeof v === "object" ? (v as Picked) : {};
  } catch {
    return {};
  }
};
export type Filter<T> = Sifted<T> & {
  kit: Kit<T>;
  total: number;
  picked: Picked;
  /** Changes when a filter does, so a long list starts at its top again */
  mark: string;
  set: (key: string, value: string) => void;
  clear: () => void;
};
/** A list and its filters. They stay as they were left, on this page and the next time you play. */
export function useFilter<T>(scope: string, list: T[], kit: Kit<T>): Filter<T> {
  const key = filterKey + scope;
  const mark = useFranchise((s) => s.tab[key]) ?? "";
  const picked = read(mark);
  return {
    ...sift(list, kit, picked),
    kit,
    total: list.length,
    picked,
    mark,
    set: (k, v) => keep(key, JSON.stringify({ ...read(useFranchise.getState().tab[key]), [k]: v })),
    clear: () => keep(key, ""),
  };
}
/** The filters of a list, how much of it they leave, and one button to drop them all */
export function FilterBar<T>({
  of: f,
  what = ["player", "players"],
  hint = "Find a player",
  label = "Filters",
  children,
  end,
}: {
  of: Filter<T>;
  what?: [one: string, many: string];
  /** What the search finds */
  hint?: string;
  /** Where a page has more than one bar */
  label?: string;
  /** Before the filters: what the list is about, such as the season */
  children?: ReactNode;
  /** After them: something that is no filter, such as the order */
  end?: ReactNode;
}) {
  const bar = useRef<HTMLDivElement>(null);
  // The button that was pressed goes away, so the focus moves to what it belonged to.
  const drop = (key: string) => {
    f.set(key, f.kit.facets?.find((x) => x.key === key)?.usual ?? "");
    bar.current?.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus();
  };
  const clear = () => {
    f.clear();
    bar.current?.querySelector<HTMLElement>("[data-key]")?.focus();
  };
  const count = f.rows.length;
  const narrows = (key: string, id: string) => {
    const n = f.all(key, id);
    return n > 0 && n < f.total;
  };
  return (
    <div className="fx-actions fx-filters" ref={bar} role="group" aria-label={label}>
      {children}
      {f.kit.facets?.map((x) => {
        const v = chosenIn(x, f.picked),
          on = f.active.some((a) => a.key === x.key);
        // What cannot narrow this list is not offered. The position stays, so it is always found.
        if (!on && x.key !== "position" && !x.choices.some((c) => narrows(x.key, c.id)))
          return null;
        return (
          <span key={x.key} className="fx-choice" data-on={on || undefined}>
            <select
              data-key={x.key}
              aria-label={x.label}
              title={x.label}
              value={v}
              onChange={(e) => f.set(x.key, e.target.value)}
            >
              <option value="">{x.any}</option>
              {x.choices
                .filter((c) => c.id === v || f.all(x.key, c.id))
                .map((c) => (
                  <option key={c.id} value={c.id} disabled={c.id !== v && !f.left(x.key, c.id)}>
                    {c.id === v ? c.name : `${c.name} (${f.left(x.key, c.id)})`}
                  </option>
                ))}
            </select>
            {on && (
              <button
                aria-label={`Remove the filter ${f.active.find((a) => a.key === x.key)!.name}`}
                onClick={() => drop(x.key)}
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </span>
        );
      })}
      {f.kit.quick?.map((x) => {
        const on = f.picked[x.key] === "yes";
        if (!on && !narrows(x.key, "yes")) return null;
        return (
          <button
            key={x.key}
            className="fx-quick"
            data-key={x.key}
            aria-pressed={on}
            title={x.title}
            disabled={!on && !f.left(x.key, "yes")}
            onClick={() => f.set(x.key, on ? "" : "yes")}
          >
            {x.name} <small>{f.left(x.key, "yes")}</small>
          </button>
        );
      })}
      {f.kit.search && (
        <label className="fx-seek" data-on={!!f.picked.search || undefined}>
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            data-key="search"
            aria-label={hint}
            placeholder={hint}
            value={f.picked.search ?? ""}
            onChange={(e) => f.set("search", e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Escape" || !f.picked.search) return;
              e.stopPropagation();
              f.set("search", "");
            }}
          />
        </label>
      )}
      {end}
      <span className="fx-found">
        <span aria-live="polite">
          <b>{count}</b>
          {count < f.total && ` of ${f.total}`} {f.total === 1 ? what[0] : what[1]}
        </span>
        {f.active.length > 0 && <button onClick={clear}>Clear</button>}
      </span>
    </div>
  );
}
/** The message and its buttons go away, so the focus moves to the bar above them first. */
const refocus = (from: Element, key?: string) =>
  from
    .closest(".fx-fill, .fx-panel, main")
    ?.querySelector<HTMLElement>(`.fx-filters [data-key${key ? `="${key}"` : ""}]`)
    ?.focus();
/** Why a list is empty, and the one filter that would bring back most */
export function NoneLeft<T>({ of: f, empty }: { of: Filter<T>; empty?: ReactNode }) {
  if (!f.total || !f.active.length) return <>{empty ?? "Nothing here."}</>;
  const best = [...f.active].sort((a, b) => b.hides - a.hides)[0];
  return (
    <>
      Nothing fits {f.active.map((a) => a.name).join(", ")}.{" "}
      {best.hides > 0 && f.active.length > 1 && (
        <button
          onClick={(e) => {
            refocus(e.currentTarget, best.key);
            f.set(best.key, f.kit.facets?.find((x) => x.key === best.key)?.usual ?? "");
          }}
        >
          Drop {best.name} ({best.hides})
        </button>
      )}{" "}
      <button
        onClick={(e) => {
          refocus(e.currentTarget);
          f.clear();
        }}
      >
        Clear the filters
      </button>
    </>
  );
}
type TableProps<T> = ComponentProps<typeof Table<T>>;
/** A table of players with its filters. Without a kit it can be filtered by position and name. */
export function FilterTable<T extends { p: Player }>({
  scope,
  kit,
  before,
  ...props
}: TableProps<T> & { scope?: string; kit?: Kit<T>; before?: ReactNode }) {
  const f = useFilter(scope ?? props.label, props.rows, kit ?? byName<T>());
  return (
    <div className="fx-fill">
      <FilterBar of={f}>{before}</FilterBar>
      <Table
        {...props}
        rows={f.rows}
        filter={f.mark}
        empty={<NoneLeft of={f} empty={props.empty} />}
      />
    </div>
  );
}
export const nameOfRow = (r: { p: Player }) => r.p.name;
const byName = <T extends { p: Player }>(): Kit<T> => ({
  search: nameOfRow,
  facets: [byPosition<T>()],
});
