import { useEffect, useState, type ReactNode } from "react";

export function RotatingPanel({ label, tabs, children }: { label: string; tabs: string[]; children: (index: number) => ReactNode }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [hover, setHover] = useState(false);
  const [focused, setFocused] = useState(false);
  const count = tabs.length;
  useEffect(() => {
    if (!playing || hover || focused || count < 2) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setIndex((current) => (current + 1) % count);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [playing, hover, focused, count]);
  const active = index % count;
  return <section className="rotating-panel" aria-label={label}
    onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
    onFocusCapture={() => setFocused(true)} onBlurCapture={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
    }}>
    <div className="rotation-heading"><h2>{label}</h2></div>
    <div className="rotation-controls" role="group" aria-label={label + " sections"}>
      {tabs.map((tab, i) => <button key={tab} aria-pressed={active === i} onClick={() => { setIndex(i); setPlaying(false); }}>{tab}</button>)}
    </div>
    <div className="rotation-window"><div key={active} className="rotation-slide">{children(active)}</div></div>
  </section>;
}
