import { useLayoutEffect, useRef } from "react";

export const shortName = (name: string) => {
  const [first, ...rest] = name.trim().split(/\s+/);
  return rest.length ? `${first[0]}. ${rest.join(" ")}` : name;
};

/** The full name when it fits, otherwise the longest shorter form that does. */
export function FitName({ name, short }: { name: string; short?: string[] }) {
  const ref = useRef<HTMLSpanElement>(null);
  const forms = [name, ...(short ?? [shortName(name), name.trim().split(/\s+/).slice(1).join(" ") || name])];
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let width = -1;
    const fit = () => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      for (const form of forms) {
        el.textContent = form;
        if (el.scrollWidth <= el.clientWidth) break;
      }
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    // The display font can arrive after the first layout.
    let live = true;
    document.fonts.ready.then(() => { if (live) { width = -1; fit(); } });
    return () => { live = false; observer.disconnect(); };
  }, [forms.join("|")]);
  return <span ref={ref} className="fit-name" title={name} />;
}
