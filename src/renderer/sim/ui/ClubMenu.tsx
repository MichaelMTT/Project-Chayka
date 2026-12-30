import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown } from "lucide-react";
import { clubName, clubOf } from "../franchise/core.mts";
import type { League } from "../franchise/types.mts";
import { Crest } from "./parts";

const COLS = 6;
/** Choose another club by its logo. Every logo has the club's name for a screen reader and a pointer. */
export function ClubMenu({
  l,
  value,
  onChange,
}: {
  l: League;
  value: string;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null),
    start = useRef<HTMLButtonElement>(null);
  const list = l.clubs
    .filter((c) => c.id !== l.user)
    .sort((a, b) => clubName(a).localeCompare(clubName(b)));
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>("[aria-checked=true]")?.focus();
    const away = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const close = () => {
    setOpen(false);
    start.current?.focus();
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      return close();
    }
    const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLS, ArrowUp: -COLS }[e.key];
    if (!by) return;
    e.preventDefault();
    const all = [...(box.current?.querySelectorAll<HTMLElement>("[role=radio]") ?? [])];
    all[all.indexOf(document.activeElement as HTMLElement) + by]?.focus();
  };
  return (
    <div
      className="fx-clubmenu"
      ref={box}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={start}
        aria-label={`Trade with ${clubName(clubOf(l, value))}. Choose another team`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Crest club={clubOf(l, value)} size={52} /> {clubName(clubOf(l, value))}{" "}
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      {open && (
        <div role="radiogroup" aria-label="Trade with" onKeyDown={key}>
          {list.map((c) => (
            <button
              key={c.id}
              role="radio"
              aria-checked={c.id === value}
              aria-label={clubName(c)}
              title={clubName(c)}
              tabIndex={c.id === value ? 0 : -1}
              onClick={() => {
                if (c.id !== value) onChange(c.id);
                close();
              }}
            >
              <Crest club={c} size={44} />
              <small>{c.short}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
