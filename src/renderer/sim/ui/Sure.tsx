import { useEffect, useRef, useState, type ReactNode } from "react";

/** A button that asks on the page before it does something that cannot be taken back. There are no popups. */
export function Sure({
  children,
  ask,
  yes,
  run,
  when = true,
  disabled,
  title,
}: {
  children: ReactNode;
  ask: string;
  /** What the button that does it says */
  yes: string;
  run: () => void;
  /** False runs it at once */
  when?: boolean;
  disabled?: boolean;
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null),
    start = useRef<HTMLButtonElement>(null),
    was = useRef(false);
  useEffect(() => {
    // Keep has the focus, so a second Enter by mistake changes nothing.
    if (open) box.current?.querySelector<HTMLButtonElement>("button:last-child")?.focus();
    else if (was.current) start.current?.focus();
    was.current = open;
  }, [open]);
  if (!open || disabled)
    return (
      <button
        ref={start}
        disabled={disabled}
        title={title}
        onClick={() => (when ? setOpen(true) : run())}
      >
        {children}
      </button>
    );
  return (
    <span
      ref={box}
      className="fx-sure"
      role="group"
      aria-label={ask}
      onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
    >
      <span>{ask}</span>
      <button
        className="primary"
        onClick={() => {
          setOpen(false);
          run();
        }}
      >
        {yes}
      </button>
      <button onClick={() => setOpen(false)}>Cancel</button>
    </span>
  );
}
