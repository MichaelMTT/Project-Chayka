import { useState, useEffect, useMemo } from "react";
import type { League, Player } from "../types";
import { lists } from "../models/watchlists.mjs";

export function useWatchlist(d: League) {
  const [rev, refresh] = useState(0);
  const [error, setError] = useState("");
  const [mode, setMode] = useState("");
  const [name, setName] = useState("");
  const [choice, choose] = useState("");
  useEffect(() => {
    const sync = () => {
      refresh((n) => n + 1);
      choose("");
      setMode("");
      setError("");
    };
    window.addEventListener("blue-watch", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("blue-watch", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const state = useMemo(() => {
    try {
      return lists(localStorage, d);
    } catch {
      return null;
    }
  }, [d, rev]);
  useEffect(() => {
    choose("");
    setMode("");
    setError("");
  }, [d]);
  function perform(action: () => void) {
    try {
      action();
      window.dispatchEvent(new Event("blue-watch"));
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not save this local watchlist.",
      );
    }
  }
  function edit(next: string) {
    setMode(next);
    setName(next === "Rename" ? (state?.active?.name ?? "") : "");
    setError("");
  }
  function submit() {
    if (!state) return;
    if (mode === "Rename") return perform(() => state.rename(name));
    const copy = mode === "Copy legacy";
    if (
      copy &&
      !window.confirm(
        "These entries may belong to another career. Copy them into a separate list for this career? The original will remain unchanged.",
      )
    )
      return;
    perform(() => state.create(name, copy, copy));
  }
  const controls = state ? (
    <div className="watchControls">
      <strong>{state.active?.name ?? "Choose a local watchlist"}</strong>
      <p>
        Choose a list when you open or reload a franchise. Start a new list for
        a different career, even in the same slot.
      </p>
      <div className="tools">
        {state.all.length > 0 && (
          <>
            <select
              aria-label="Local watchlist"
              value={choice || state.active?.id || ""}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">Choose list</option>
              {state.all.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.ids.length})
                </option>
              ))}
            </select>
            <button
              disabled={!choice || choice === state.active?.id}
              onClick={() => perform(() => state.select(choice))}
            >
              Switch
            </button>
          </>
        )}
        <button onClick={() => edit("New list")}>New list</button>
        {state.active && <button onClick={() => edit("Rename")}>Rename</button>}
        {!!state.legacyCount && (
          <button onClick={() => edit("Copy legacy")}>
            Copy legacy ({state.legacyCount})
          </button>
        )}
      </div>
      {mode && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label>
            {mode}{" "}
            <input
              autoFocus
              maxLength={60}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <button>Save list</button>
          <button type="button" onClick={() => edit("")}>
            Cancel
          </button>
        </form>
      )}
      {state.legacyBroken && (
        <p role="alert">
          The legacy list is unreadable. Its data was preserved.
        </p>
      )}
      {!!state.missing && (
        <p role="status">
          {state.missing} unavailable or ambiguous entries retained.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  ) : (
    <p role="alert">
      Local watchlists cannot be read. Editing is disabled to protect them.
    </p>
  );
  return {
    controls,
    players: state?.members ?? [],
    active: state?.active,
    toggle: (p: Player) => state && perform(() => state.toggle(p)),
  };
}
