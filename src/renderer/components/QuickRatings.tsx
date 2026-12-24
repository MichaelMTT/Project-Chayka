import { useState } from "react";
import type { League } from "../types";
import { SaveActions, submitEdit, type Choice } from "./SaveActions";
import { Avatar } from "./Artwork";
import { useSort } from "./SortHeading";

const groups = {
  Skating: ["Speed", "Acceleration", "Agility", "Balance", "Endurance"],
  Shooting: ["Wrist shot accuracy", "Wrist shot power", "Slap shot accuracy", "Slap shot power"],
  Offence: ["Offensive awareness", "Deking", "Hand eye", "Passing", "Puck control", "Poise"],
  Defence: ["Defensive awareness", "Faceoffs", "Shot blocking", "Stick checking"],
  Physical: ["Strength", "Aggressiveness", "Body checking", "Durability", "Fighting skill", "Discipline"],
};
type Review = { ticket: string; changes: { player: string; label: string; before: number; after: number }[] };

export function QuickRatings({ d }: { d: League }) {
  const [team, setTeam] = useState(d.controlledTeam);
  const [group, setGroup] = useState<keyof typeof groups>("Skating");
  const attributes = groups[group];
  const [draft, setDraft] = useState<Record<number, Record<string, string>>>({});
  const [review, setReview] = useState<Review>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const teams = [...new Set(d.players.filter((p) => p.position !== "G").map((p) => p.team))]
    .filter((id) => d.teams[id]).sort((a, b) => d.teams[a].localeCompare(d.teams[b]));
  const players = d.players.filter((p) => p.team === team && p.position !== "G");
  // Sorted by the saved ratings, so a row stays put while it is edited.
  const { rows, headings } = useSort(players, [
    { key: "name", label: "Player", value: (p) => p.name },
    ...attributes.map((key) => ({ key, label: key, value: (p: (typeof players)[number]) => p.bio.attributes[key] })),
  ]);
  const batch = d.players.flatMap((p) => {
    const changes = Object.entries(draft[p.offset] ?? {}).filter(([key, value]) => value !== String(p.bio.attributes[key]));
    return changes.length ? [{
      offset: p.offset, playerId: p.playerId,
      values: Object.fromEntries(changes.map(([key, value]) => ["active_" + key.toLowerCase().replaceAll(" ", "_"), Number(value)])),
    }] : [];
  });
  const invalid = !batch.length || batch.length > 50 || batch.some((row) =>
    Object.values(row.values).some((value) => !Number.isInteger(value) || value < 1 || value > 99));
  async function send(action: "preview" | Choice) {
    if (busy || invalid || (action !== "preview" && !review)) return;
    setBusy(true);
    setMessage("");
    try {
      const first = batch[0];
      const result = await submitEdit(action, {
        offset: first.offset, playerId: first.playerId, values: {}, version: d.version,
        batch, ticket: review?.ticket,
      });
      if (action === "preview") setReview(result as Review);
      else {
        setReview(undefined);
        setDraft({});
        if (action === "export") setMessage("Verified copy saved to " + (result as { folder: string }).folder);
      }
    } catch (error) {
      setReview(undefined);
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }
  return <fieldset disabled={busy} className="quick-ratings">
    <p>Edit cells from 1 to 99, then review the batch. This grid uses the loaded franchise.</p>
    <div className="tools">
      <label>Club <select value={team ?? ""} onChange={(e) => setTeam(e.target.value ? Number(e.target.value) : null)}>
        <option value="">Select a club</option>
        {teams.map((id) => <option key={id} value={id}>{d.teams[id]}</option>)}
      </select></label>
      <label>Attributes <select value={group} onChange={(e) => setGroup(e.target.value as keyof typeof groups)}>
        {Object.keys(groups).map((name) => <option key={name}>{name}</option>)}
      </select></label>
      <button disabled={invalid} onClick={() => void send("preview")}>Review {batch.length} skaters</button>
      <button disabled={!Object.keys(draft).length} onClick={() => { setDraft({}); setReview(undefined); setMessage(""); }}>Clear edits</button>
    </div>
    {review && <section className="guide">
      <h3>Review changes</h3>
      {review.changes.map((change, index) => <div key={index}>{change.player} · {change.label} · {change.before} → {change.after}</div>)}
      <SaveActions d={d} busy={busy} save={send} cancel={() => setReview(undefined)} />
    </section>}
    <p role="status">{busy ? "Checking the save…" : message}</p>
    <div className="sheet viewport-sheet"><table>
      <thead><tr>{headings}</tr></thead>
      <tbody>{rows.map((p) => <tr key={p.offset}>
        <td><Avatar p={p} /> {p.name}</td>
        {attributes.map((key) => <td key={key}>{p.bio.attributes[key] == null ? "—" :
          <input aria-label={p.name + " " + key} type="number" min={1} max={99} step={1}
            value={draft[p.offset]?.[key] ?? p.bio.attributes[key]}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => {
              const value = e.target.value;
              setDraft((old) => ({ ...old, [p.offset]: { ...old[p.offset], [key]: value } }));
              setReview(undefined);
              setMessage("");
            }}/>}</td>)}
      </tr>)}</tbody>
    </table></div>
  </fieldset>;
}
