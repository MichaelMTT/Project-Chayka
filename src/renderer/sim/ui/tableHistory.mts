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

// Directory, schedule and scouting panels aren't Table components. Keep only positions and
// a control identity, never a reference to a detached page or a copy of a roster.
const panels =
  ".fx-world .fx-panel-body, .fx-worlddays, .fx-scouting .fx-sheet:not([aria-label]), [aria-label='Pro report'] .fx-panel-body";
function panelBoxes() {
  return Array.from(window.document?.querySelectorAll?.<HTMLElement>(panels) ?? []).filter(
    (el) => el.clientHeight,
  );
}
function identity(b: Element) {
  return b.getAttribute("aria-label") ?? b.textContent;
}
export function historyPlaces(behind?: { tables: ReturnType<typeof tablePlaces> }) {
  const positions = panelBoxes().map((box) => {
    const active = document.activeElement;
    const button = active?.closest<HTMLButtonElement>("button");
    const controls =
      button && box.contains(button) && !button.closest(".fx-sheet[aria-label]")
        ? Array.from(box.querySelectorAll("button"))
        : [];
    return {
      top: box.scrollTop,
      left: box.scrollLeft,
      index: button ? controls.indexOf(button) : -1,
      key: button ? identity(button) : null,
    };
  });
  const tables = tablePlaces();
  if (behind)
    for (const [label, place] of behind.tables) if (!tables.has(label)) tables.set(label, place);
  return { tables, positions };
}
export function restorePanels(saved: ReturnType<typeof historyPlaces>) {
  panelBoxes().forEach((box, i) => {
    const pos = saved.positions[i];
    if (!pos) return;
    box.scrollTo(pos.left, pos.top);
    if (pos.index < 0) return;
    const buttons = Array.from(box.querySelectorAll("button"));
    const b = buttons[pos.index];
    if (b && identity(b) === pos.key) b.focus({ preventScroll: true });
  });
}
