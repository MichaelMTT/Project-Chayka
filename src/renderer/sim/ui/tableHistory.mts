import type { Sort } from "./SortHeading";

/** Only the current table's UI state. Never retain a roster, DOM tree or save. */
type TablePlace = {
  page: number;
  sort?: Sort;
  lit: string;
  filter?: string;
  left: number;
  top: number;
  row?: string;
  button?: number;
};
const tables = new WeakMap<HTMLElement, Omit<TablePlace, "left" | "top">>();
export const trackTable = (el: HTMLElement, state: Omit<TablePlace, "left" | "top">) =>
  tables.set(el, state);
export function tablePlaces() {
  const places = new Map<string, TablePlace>();
  for (const box of window.document?.querySelectorAll?.<HTMLElement>(".fx-sheet") ?? []) {
    const state = tables.get(box);
    const label = box.getAttribute("aria-label");
    if (!state || !label || !box.clientHeight) continue;
    const active = document.activeElement;
    const row = active && box.contains(active) ? active.closest<HTMLElement>("tr[data-row]") : null;
    places.set(label, {
      ...state,
      top: box.scrollTop,
      left: box.scrollLeft,
      row: row?.dataset.row,
      button: row
        ? Array.from(row.querySelectorAll<Element>("button")).indexOf(active!)
        : undefined,
    });
  }
  return places;
}
export function restoreTable(box: HTMLElement, place: TablePlace) {
  box.scrollTo(place.left, place.top);
  if (place.row && place.button !== undefined && place.button >= 0) {
    const row = Array.from(box.querySelectorAll<HTMLElement>("tr[data-row]")).find(
      (r) => r.dataset.row === place.row,
    );
    row?.querySelectorAll("button")[place.button]?.focus({ preventScroll: true });
  }
}
