import type { ReactNode } from "react";

/**
 * The window never scrolls. A page is a Top line and then boxes that share the rest of the height.
 * Only what is inside a box scrolls.
 */
export function Top({
  title,
  note,
  tabs,
  children,
}: {
  title: ReactNode;
  note?: ReactNode;
  tabs?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="fx-top">
      <h1>{title}</h1>
      {tabs}
      {note && <span className="fx-muted fx-top-note">{note}</span>}
      {children && <div className="fx-top-more">{children}</div>}
    </div>
  );
}
/** Boxes side by side that fill the height. `cols` and `rows` are grid tracks. */
export function Grid({
  cols,
  rows,
  className = "",
  children,
}: {
  cols?: string;
  rows?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`fx-grid ${className}`}
      style={{ gridTemplateColumns: cols, gridTemplateRows: rows }}
    >
      {children}
    </div>
  );
}
/** One box: a heading that stays, and content that scrolls when it is longer than the box. */
export function Panel({
  title,
  more,
  className = "",
  children,
  label,
}: {
  title?: ReactNode;
  /** Buttons at the end of the heading */
  more?: ReactNode;
  className?: string;
  label?: string;
  children: ReactNode;
}) {
  return (
    <section className={`fx-panel ${className}`} aria-label={label}>
      {title && (
        <h2>
          <span>{title}</span>
          {more}
        </h2>
      )}
      <div className="fx-panel-body">{children}</div>
    </section>
  );
}
