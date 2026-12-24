import { useCallback, useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";

const EASE = "cubic-bezier(.2,.8,.2,1)";
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The portrait next to the control that was just used. */
const portrait = () => (document.querySelector("[data-lit]:hover") ?? document.activeElement)
  ?.closest(".spotlight,tr,li,button,.league-player-card,.data-preview,.talk,.quick section")
  ?.querySelector<HTMLElement>(".avatar") ?? null;

/** Applies an update while the clicked player's photo grows into its new place. */
export function carryPortrait(update: () => void) {
  if (calm() || document.hidden || !document.startViewTransition) return update();
  const photo = portrait();
  if (photo) photo.style.viewTransitionName = "player-photo";
  const transition = document.startViewTransition(() => {
    if (photo) photo.style.viewTransitionName = "";
    flushSync(update);
  });
  // A second click or a hidden window skips the animation. The update still runs.
  transition.ready.catch(() => {});
  transition.finished.catch(() => {});
}

/** Moves a page in from the side it sits on in the navigation. */
export function usePageMotion(position: number) {
  const page = useRef<HTMLDivElement>(null);
  const last = useRef(position);
  useLayoutEffect(() => {
    const from = last.current;
    last.current = position;
    if (from === position || calm()) return;
    page.current?.animate(
      [{ opacity: 0, transform: `translateX(${position > from ? 36 : -36}px)` }, { opacity: 1, transform: "none" }],
      { duration: 280, easing: EASE },
    );
  }, [position]);
  return page;
}

/**
 * Moves [data-flip] elements from where they were to where the next render puts them.
 * An element that is new starts at the [data-flip-from] element with the same id.
 */
export function useFlip<T extends HTMLElement>() {
  const root = useRef<T>(null);
  const before = useRef<Map<string, DOMRect>>(undefined);
  const capture = useCallback(() => {
    if (calm() || !root.current) return;
    const seen = new Map<string, DOMRect>();
    for (const key of ["flipFrom", "flip"] as const)
      for (const el of root.current.querySelectorAll<HTMLElement>(key === "flip" ? "[data-flip]" : "[data-flip-from]"))
        seen.set(el.dataset[key]!, el.getBoundingClientRect());
    before.current = seen;
  }, []);
  useLayoutEffect(() => {
    const seen = before.current;
    before.current = undefined;
    if (!seen) return;
    for (const el of root.current?.querySelectorAll<HTMLElement>("[data-flip]") ?? []) {
      const old = seen.get(el.dataset.flip!);
      if (!old) continue;
      const now = el.getBoundingClientRect();
      const x = old.left - now.left, y = old.top - now.top;
      if (Math.abs(x) + Math.abs(y) < 2) continue;
      el.animate(
        [{ transform: `translate(${x}px,${y}px)`, zIndex: 2 }, { transform: "none", zIndex: 2 }],
        { duration: 380, easing: EASE },
      );
    }
  });
  return [root, capture] as const;
}
