import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function closeWorkspacePage() {
  window.dispatchEvent(new Event("blue-close-workspace-page"));
}

export function WorkspaceDialog({ label, title = label, detail, icon, trigger, children }: { label: string; title?: string; detail?: string; icon?: ReactNode; trigger?: ReactNode; children: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  const outlet = document.getElementById("workspace-page");
  useLayoutEffect(() => {
    const close = () => setExpanded(false);
    window.addEventListener("blue-close-workspace-page", close);
    return () => window.removeEventListener("blue-close-workspace-page", close);
  }, []);
  return <>
    {trigger
      ? <button aria-label={label} onClick={() => setExpanded(true)}>{trigger}</button>
      : <button onClick={() => setExpanded(true)}>{icon}{label}{detail && <span>{detail}</span>}</button>}
    {expanded && outlet && createPortal(<main className="work expanded-workspace" aria-label={title}>
      <div className="expanded-heading">
        <button onClick={() => setExpanded(false)}>← Back</button>
        <h1>{title}</h1>
      </div>
      {children}
    </main>, outlet)}
  </>;
}

export function useTablePages<T>(rows: T[], view: string) {
  const sheet = useRef<HTMLElement>(null);
  const [requested, setRequested] = useState({ view, page: 0 });
  const [size, setSize] = useState(6);
  useLayoutEffect(() => {
    const element = sheet.current;
    if (!element) return;
    function measure() {
      if (!element) return;
      const header = element.querySelector("thead")?.getBoundingClientRect().height ?? 0;
      const footer = element.querySelector("tfoot")?.getBoundingClientRect().height ?? 0;
      const row = Math.max(42, ...Array.from(element.querySelectorAll("tbody tr"), (tr) => tr.getBoundingClientRect().height));
      const top = element.getBoundingClientRect().top + window.scrollY;
      setSize(Math.max(1, Math.floor((innerHeight - top - header - footer - 66) / Math.ceil(row))));
    }
    measure();
    window.addEventListener("resize", measure);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => { observer.disconnect(); window.removeEventListener("resize", measure); };
  }, [view, rows.length]);
  const last = Math.max(0, Math.ceil(rows.length / size) - 1);
  const page = requested.view === view ? Math.min(requested.page, last) : 0;
  return {
    sheet,
    rows: rows.slice(page * size, (page + 1) * size),
    pager: <div className="roster-pages" aria-label="Table pages">
      <button disabled={!page} onClick={() => setRequested({ view, page: page - 1 })}>Previous</button>
      <span role="status">Page {page + 1} of {last + 1}, {rows.length.toLocaleString()} rows</span>
      <button disabled={page === last} onClick={() => setRequested({ view, page: page + 1 })}>Next</button>
    </div>,
  };
}
