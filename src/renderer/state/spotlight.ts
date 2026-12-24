import { useEffect, useRef, useState, type MouseEvent } from "react";

/**
 * Pointing at a row shows it in the panel beside the table. Clicking anywhere on it opens it.
 * Focus does the same as pointing, so the keyboard gets both.
 */
export function useSpotlight<T>(rows: T[], open: (row: T) => void) {
  const [held, hold] = useState<T>();
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const current = held !== undefined && rows.includes(held) ? held : rows[0];
  const row = (item: T) => ({
    "data-lit": item === current || undefined,
    // A short wait keeps the panel still while the pointer crosses rows on its way to it.
    onPointerEnter: () => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => hold(item), 70);
    },
    onPointerLeave: () => window.clearTimeout(timer.current),
    onFocus: () => hold(item),
    onClick: (event: MouseEvent) => {
      if (!(event.target as HTMLElement).closest("select,input,label,a,[data-own-action]")) open(item);
    },
  });
  return { current, row };
}
