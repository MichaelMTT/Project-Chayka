import { useCallback, useEffect, useRef, useState } from "react";
import { SlotCrest } from "../components/Artwork";
import { accentFor, clubNamed, nameParts } from "../models/nhlClubs.mjs";
import { Settings } from "./Settings";
import { handover, handoverKey } from "../sim/franchise/fromSave.mts";
import type { Card } from "../types";

type Folders = { saves: string; game: string; faceoff: string };
const steps: { key: keyof Folders; title: string; detail: string }[] = [
  { key: "faceoff", title: "Faceoff", detail: "The CrossCrease Faceoff folder that holds builds/rc15." },
  { key: "game", title: "NHL 27", detail: "The game folder with eboot.bin and Data. Portraits and logos come from here." },
  { key: "saves", title: "Franchise saves", detail: "The folder that holds your BeAGM slots." },
];
const clean = (e: unknown) => String(e).replace(/^Error: (Error invoking remote method '[\w-]+': )?(Error: )?/, "");
const usable = (c: Card) => c.modified > 0 && !["Incomplete or unsupported", "Check slot metadata"].includes(c.state);
const kind = (slot: string) => {
  const n = Number(slot.slice(5));
  return n < 12 ? `Manual save ${n + 1}` : n <= 14 ? "Autosave" : slot;
};
const played = (value?: string) => value
  ? new Date(value + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "Date unavailable";

/** Opens Blue Line's own franchise, with the players of a save when one is named. */
async function play(slot?: string) {
  localStorage.removeItem(handoverKey);
  if (slot) {
    const league = await window.ice.open(slot);
    if (!league) return;
    localStorage.setItem(handoverKey, JSON.stringify(handover(league)));
  }
  await window.ice.page("franchise");
}

export function StartMenu({ open, choose, busy, online }: { open: (slot: string) => void; choose: () => void; busy: boolean; online: () => void }) {
  const [folders, set] = useState<Folders>();
  const [settings, showSettings] = useState(false);
  const [error, fail] = useState("");
  const load = useCallback((key?: string) => {
    fail("");
    return window.ice.locations(key).then((next) => {
      set({ ...next });
      if (key) window.dispatchEvent(new Event("blue-locations"));
    }).catch((e) => fail(clean(e)));
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (!folders) return <main className="start"><p role="status">{error || "Looking for NHL 27…"}</p></main>;
  if (settings) return <main className="start start-settings"><button onClick={() => { showSettings(false); void load(); }}>Back to franchises</button><Settings /></main>;
  return folders.saves && folders.game && folders.faceoff || folders.saves && localStorage.getItem("blue-setup-skipped")
    ? <Select open={open} choose={choose} busy={busy} online={online} settings={() => showSettings(true)} />
    : <Setup folders={folders} load={load} error={error} choose={choose} busy={busy}
        skip={() => { localStorage.setItem("blue-setup-skipped", "yes"); set({ ...folders }); }} />;
}

function Setup({ folders, load, error, choose, busy, skip }: { folders: Folders; load: (key?: string) => Promise<void>; error: string; choose: () => void; busy: boolean; skip: () => void }) {
  return <main className="start setup">
    <h1>Set up Blue Line</h1>
    <section className="setup-play"><div><h2>Play without NHL 27</h2><p>Run your own club in Blue Line: games, trades, drafts and seasons. Nothing to set up.</p></div>
      <button className="primary" disabled={busy} onClick={() => void play()}>Play Blue Line</button></section>
    <h2>Use your NHL 27 franchise</h2>
    <p>Show Blue Line where your game and saves are. You only do this once, and nothing in these folders changes.</p>
    <ol>{steps.map((s) => <li key={s.key} data-ready={!!folders[s.key]}>
      <div><h2>{s.title}</h2><p>{folders[s.key] || s.detail}</p></div>
      <button onClick={() => load(s.key)}>{folders[s.key] ? "Change folder" : "Choose folder"}</button>
    </li>)}</ol>
    {error && <p role="alert">{error}</p>}
    <div className="tools"><button onClick={() => load("defaults")}>Search again</button>
      {folders.saves && <button onClick={skip}>Continue without {folders.game ? "Faceoff" : "game artwork"}</button>}
      <button disabled={busy} onClick={choose}>Open a single save folder</button></div>
  </main>;
}

function Select({ open, choose, busy, online, settings }: { open: (slot: string) => void; choose: () => void; busy: boolean; online: () => void; settings: () => void }) {
  const [cards, set] = useState<Card[]>([]);
  const [chosen, choice] = useState<string>();
  const [message, tell] = useState("Reading your franchises…");
  const run = useRef(0);
  const [sending, send] = useState(false);
  const carry = async (slot?: string) => {
    run.current++;
    send(true);
    tell(slot ? "Reading the players of this save…" : "");
    try {
      await play(slot);
    } catch (e) {
      tell(clean(e));
    } finally {
      send(false);
    }
  };
  const refresh = useCallback(async () => {
    const job = ++run.current;
    try {
      let list = await window.ice.slots();
      const tried = new Set<string>();
      while (run.current === job) {
        set(list);
        // Read unseen saves one at a time, newest first. Results are cached by content.
        const next = list.filter((c) => c.state === "Unverified" && c.modified > 0 && !tried.has(c.slot)).sort((a, b) => b.modified - a.modified)[0];
        if (!next) break;
        tried.add(next.slot);
        tell(`Reading ${kind(next.slot)}…`);
        list = await window.ice.slots(next.slot);
      }
      if (run.current === job) tell("");
    } catch (e) {
      if (run.current === job) tell(clean(e));
    }
  }, []);
  useEffect(() => { void refresh(); return () => { run.current++; }; }, [refresh]);
  const rows = [...cards].sort((a, b) => Number(usable(b)) - Number(usable(a)) || b.modified - a.modified);
  const newest = rows.find(usable);
  // Autosaves cannot be overwritten, so prefer a manual save of the same moment.
  const twin = newest?.date ? rows.find((c) => usable(c) && Number(c.slot.slice(5)) < 12 && c.date === newest.date && c.record === newest.record && c.team === newest.team) : undefined;
  const current = rows.find((c) => c.slot === chosen) ?? twin ?? newest;
  const club = clubNamed(current?.team);
  const accent = club ? accentFor(club, "#000000") : undefined;
  useEffect(() => {
    if (accent) document.documentElement.style.setProperty("--club-accent", accent);
    if (club) document.documentElement.style.setProperty("--club-field", club.field);
  }, [accent, club]);
  const parts = nameParts(current?.team);
  return <main className="start select">
    <section className="select-hero" aria-label="Selected franchise">
      {current ? <>
        {current.art != null && <SlotCrest key={current.art} art={current.art} />}
        <h1 key={current.team}><span>{parts.place}</span>{parts.nickname || kind(current.slot)}</h1>
        <dl>
          <div><dt>Record</dt><dd>{current.record ?? "—"}</dd></div>
          <div><dt>Points</dt><dd>{current.points ?? "—"}</dd></div>
          <div><dt>Franchise date</dt><dd>{played(current.date)}</dd></div>
        </dl>
        <button className="primary" disabled={busy} onClick={() => { run.current++; open(current.slot); }}>{busy ? "Opening franchise…" : "Continue franchise"}</button>
        <button className="select-carry" disabled={busy || sending} onClick={() => void carry(current.slot)}>{sending ? "Preparing…" : "Play these rosters in Blue Line"}</button>
      </> : <><h1>No franchises yet</h1><p>{message || "Save a franchise in NHL 27, then refresh this list."}</p></>}
    </section>
    <section className="select-list" aria-label="Franchise saves">
      <div className="select-heading"><h2>Franchise saves</h2><span role="status">{message}</span></div>
      <div className="select-rows">{rows.map((c) => <button key={c.slot} disabled={!usable(c)} aria-pressed={c === current}
        onClick={() => choice(c.slot)} onDoubleClick={() => { if (!busy) { run.current++; open(c.slot); } }}>
        <span className="slot-mark" data-crest={c.art != null}>{clubNamed(c.team)?.abbreviation ?? "—"}{c.art != null && <SlotCrest key={c.art} art={c.art} />}</span>
        <span><strong>{c.team ?? kind(c.slot)}</strong><small>{c.team ? kind(c.slot) : usable(c) ? "Not read yet" : "This save cannot be opened"}</small></span>
        <span className="slot-record">{c.record ?? ""}<small>{c.date ? played(c.date) : ""}</small></span>
        <time>{c.modified ? new Date(c.modified).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : ""}</time>
      </button>)}</div>
      <div className="tools"><button onClick={() => void refresh()}>Refresh</button><button disabled={busy} onClick={choose}>Open another folder</button><button disabled={busy || sending} onClick={() => void carry()}>Play without NHL 27</button><button onClick={online}>Join online league</button><button onClick={settings}>Settings</button></div>
    </section>
  </main>;
}
