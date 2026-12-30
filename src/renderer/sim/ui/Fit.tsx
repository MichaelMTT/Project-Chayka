import { useLayoutEffect, useRef, type ElementType, type ReactNode } from "react";

/**
 * A box that shows as many whole parts as it has room for, the most important first, and never
 * scrolls. What does not fit is hidden, also from the keyboard. Only for a summary: the page has
 * to offer the way to the rest.
 */
export function Fit({
  as: Tag = "div",
  parts = ":scope > *",
  keep,
  className,
  children,
  ...more
}: {
  as?: ElementType;
  /** The parts that are shown or hidden as a whole */
  parts?: string;
  /** The part that always shows. The ones before it give way when it does not fit. */
  keep?: string;
  className?: string;
  children: ReactNode;
  [aria: `aria-${string}`]: string | undefined;
}) {
  const box = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      const all = [...el.querySelectorAll<HTMLElement>(parts)];
      // An SVG has no hidden property, only the attribute.
      for (const x of all) x.removeAttribute("hidden");
      const end = el.getBoundingClientRect().bottom + 1;
      // Something with the focus stays, or the keyboard would lose its place.
      for (const x of all)
        if (x.getBoundingClientRect().bottom > end && !x.contains(document.activeElement))
          x.setAttribute("hidden", "");
      const held = keep ? all.findIndex((x) => x.matches(keep)) : -1;
      if (held > 0 && all[held].hasAttribute("hidden")) {
        const low = (x: HTMLElement) => x.getBoundingClientRect().bottom > end;
        all[held].removeAttribute("hidden");
        for (let i = 0; i < held && low(all[held]); i++) all[i].setAttribute("hidden", "");
      }
      // A heading over a list of which nothing fits says nothing.
      for (const x of all) {
        if (!/^H[2-6]$/.test(x.tagName) || x.contains(document.activeElement)) continue;
        const under = all.filter((y) => x.nextElementSibling?.contains(y));
        if (under.length && under.every((y) => y.hasAttribute("hidden")))
          x.setAttribute("hidden", "");
      }
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  });
  return (
    <Tag ref={box} className={`fx-fit ${className ?? ""}`} {...more}>
      {children}
    </Tag>
  );
}
