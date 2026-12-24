import { BoardPreflight } from "./BoardPreflight";
import { LineReview } from "./LineReview";
import { useState } from "react";
import type { League } from "../types";
import {
  slots,
  limit,
  keyOf,
  parseDraft,
  reconcile,
  type Boards,
  type Draft,
} from "../models/rosterModel.mjs";
const prefix = "blue-lines-v1/";
function list() {
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith(prefix))
      .map((k) => {
        try {
          return JSON.parse(k.slice(prefix.length));
        } catch {
          return null;
        }
      })
      .filter(
        (a) =>
          Array.isArray(a) &&
          a.length === 2 &&
          a.every((x) => typeof x === "string"),
      ) as string[][];
  } catch {
    return [];
  }
}
export function DraftShelf({
  d,
  current,
  apply,
}: {
  d: League;
  current: Boards;
  apply: (next: Boards) => void;
}) {
  const [saved, refresh] = useState(list),
    [career, setCareer] = useState(""),
    [name, setName] = useState(""),
    [pending, preview] = useState<Draft>(),
    [msg, tell] = useState("");
  const [source, remember] = useState("");
  const key = prefix + JSON.stringify([career.trim(), name.trim()]);
  async function run(action: string, file?: File) {
    tell("");
    preview(undefined);
    try {
      if (action === "import") {
        if (!file || file.size > limit)
          throw Error("Choose a JSON draft up to 64 KiB.");
        const raw = await file.text();
        const draft = parseDraft(raw);
        setCareer("");
        setName("");
        remember(raw);
        preview(draft);
        return;
      }
      if (!career.trim() || !name.trim())
        throw Error("Enter a career and a draft name.");
      if (action === "load") {
        const raw = localStorage.getItem(key);
        if (raw === null)
          throw Error("No draft found with that career and name.");
        const draft = parseDraft(raw);
        if (draft.career !== career.trim() || draft.name !== name.trim())
          throw Error("Draft identity mismatch.");
        remember(raw);
        preview(draft);
        return;
      }
      const data = JSON.stringify({
        schema: 1,
        career: career.trim(),
        name: name.trim(),
        revision: d.version,
        team: d.controlledTeam,
        boards: current,
      });
      parseDraft(data);
      if (action === "save") {
        if (localStorage.getItem(key) !== null)
          throw Error("Choose a new draft name to preserve the original.");
        localStorage.setItem(key, data);
        refresh(list());
        tell("Saved locally.");
        return;
      }
      const link = document.createElement("a");
      link.download = "line-plan.json";
      link.href = URL.createObjectURL(
        new Blob([data], { type: "application/json" }),
      );
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch (e) {
      tell(
        e instanceof SyntaxError
          ? "Unreadable draft. Check the file and career selection."
          : String(e),
      );
    }
  }
  const result = pending && reconcile(d, pending);
  const names = new Map(
    d.players.map((p) => [keyOf(p), p.name + " #" + p.playerId]),
  );
  const show = (id: string) =>
    id ? (names.get(id) ?? "Missing " + id) : "Empty";
  return (
    <details>
      <summary>Named drafts and JSON</summary>
      <p>
        Choose a career explicitly each time. Saved drafts remain unchanged. Use
        a new name for each revision. Export includes player identifiers.
      </p>
      <div className="clubFields">
        <label>
          Career
          <input
            list="careers"
            maxLength={60}
            value={career}
            onChange={(e) => setCareer(e.target.value)}
          />
        </label>
        <datalist id="careers">
          {Array.from(new Set(saved.map((a) => a[0]))).map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <label>
          Draft name
          <input
            list="drafts"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <datalist id="drafts">
          {saved
            .filter((a) => a[0] === career)
            .map((a) => (
              <option key={a[1]} value={a[1]} />
            ))}
        </datalist>
        <button onClick={() => run("save")}>Save new draft</button>
        <button onClick={() => run("load")}>Review saved</button>
        <button onClick={() => run("export")}>Export current JSON</button>
        <label>
          Import JSON
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void run("import", file);
            }}
          />
        </label>
      </div>
      <p role="status">{msg}</p>
      {pending && result && (
        <div>
          <BoardPreflight
            version={d.version}
            raw={source}
            label="Check original draft against save"
          />
          <LineReview
            d={d}
            boards={pending.boards}
            apply={
              career.trim() === pending.career
                ? (next) => {
                    apply(next);
                    preview(undefined);
                    tell("Local repair applied. Undo restores both boards.");
                  }
                : undefined
            }
          />
          <strong>
            {pending.career} / {pending.name} ·{" "}
            {result.changed ? "Revision or team changed" : "Same revision"}
          </strong>
          <p>
            Current board → draft → reconciled. Missing or moved players leave
            empty slots. Enter the source career above to confirm.
          </p>
          {(["NHL", "AHL"] as const).map((c) =>
            slots.map((s) => {
              const a = current[c][s],
                b = pending.boards[c][s],
                after = result.next[c][s];
              return a === b && b === after ? null : (
                <p key={c + s}>
                  {c} {s} · {show(a)} → {show(b)} → {show(after)}
                </p>
              );
            }),
          )}
          <button
            disabled={career.trim() !== pending.career}
            onClick={() => {
              apply(result.next);
              preview(undefined);
              tell("Reconciled on local boards. Undo restores prior boards.");
            }}
          >
            Apply reconciled boards
          </button>
          <button onClick={() => preview(undefined)}>Cancel review</button>
        </div>
      )}
    </details>
  );
}
