import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown } from "lucide-react";
import { clubName, clubOf } from "../franchise/core.mts";
import type { League } from "../franchise/types.mts";
import { Crest } from "./parts";

const COLS = 6;

/** Browse logos without changing the trade partner until a team is selected. */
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
  const [active, setActive] = useState(value);
  const groupId = useId();
  const box = useRef<HTMLDivElement>(null);
  const start = useRef<HTMLButtonElement>(null);
  const club = clubOf(l, value);
  const list = l.clubs
    .filter((c) => c.id !== l.user)
    .sort((a, b) => clubName(a).localeCompare(clubName(b)));
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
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
  const show = () => {
    setActive(value);
    setOpen(true);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    const all = [...(box.current?.querySelectorAll<HTMLElement>("[role=option]") ?? [])];
    const index = all.indexOf(document.activeElement as HTMLElement);
    const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLS, ArrowUp: -COLS }[e.key];
    const next =
      e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : by ? index + by : undefined;
    if (next === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    all[Math.max(0, Math.min(next, all.length - 1))]?.focus();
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
        aria-label={`Trade with ${clubName(club)}. Choose another team`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? groupId : undefined}
        onClick={() => (open ? close() : show())}
        onKeyDown={(e) => {
          if (e.key === "Escape" && open) {
            e.preventDefault();
            e.stopPropagation();
            close();
          } else if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            show();
          }
        }}
      >
        <Crest club={club} size={52} />
        <span>{clubName(club)}</span>
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      {open && (
        <div id={groupId} role="listbox" aria-label="Trade partner" onKeyDown={key}>
          {list.map((c) => (
            <button
              key={c.id}
              role="option"
              aria-selected={c.id === value}
              aria-label={clubName(c)}
              title={clubName(c)}
              tabIndex={c.id === active ? 0 : -1}
              onFocus={() => setActive(c.id)}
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
