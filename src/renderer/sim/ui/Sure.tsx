import { useEffect, useRef, useState, type ReactNode } from "react";

/** A button that asks on the page before it does something that cannot be taken back. A consequential action can opt into a focused review. */
export function Sure({
  children,
  ask,
  yes,
  run,
  modal = false,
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
  modal?: boolean;
  when?: boolean;
  disabled?: boolean;
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const review = useRef<HTMLDialogElement>(null);
  const box = useRef<HTMLSpanElement>(null),
    start = useRef<HTMLButtonElement>(null),
    was = useRef(false);
  useEffect(() => {
    const dialog = review.current;
    if (dialog && open) dialog.showModal();
    // Keep has the focus, so a second Enter by mistake changes nothing.
    if (open) box.current?.querySelector<HTMLButtonElement>("button:last-child")?.focus();
    else if (was.current) start.current?.focus();
    was.current = open;
    return () => dialog?.close();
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
  const prompt = (
    <span
      ref={box}
      className="fx-sure"
      role="group"
      aria-label={ask}
      onKeyDown={(e) => {
        if (modal) e.stopPropagation();
        if (e.key === "Escape") {
          e.preventDefault();
          setOpen(false);
        }
        if (modal && e.key === "Tab") {
          e.preventDefault();
          const buttons = e.currentTarget.querySelectorAll("button");
          buttons[document.activeElement === buttons[0] ? 1 : 0]?.focus();
        }
      }}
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
  return modal ? (
    <dialog
      className="fx-assignment"
      ref={review}
      aria-label="Review AHL assignment"
      onCancel={() => setOpen(false)}
    >
      {prompt}
    </dialog>
  ) : (
    prompt
  );
}
