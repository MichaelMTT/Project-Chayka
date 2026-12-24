import { SaveActions, submitEdit, type Choice } from "./SaveActions";
import { useState } from "react";
import type { Player, League } from "../types";
type Value = string | number;
type Field = {
  label: string;
  group: string;
  value: Value;
  min: number;
  max: number;
  step: number;
  choices: Record<string, string> | null;
};
type Review = {
  ticket: string;
  changes: { label: string; before: Value; after: Value }[];
  base: number;
  growth: number;
  mirrors: number;
  payroll: number;
};
type Export = { slot: string; folder: string; checksums: number };
type Values = Record<string, Value>;

export default function PlayerEditor({
  d,
  p,
  initial,
}: {
  d: League;
  p: Player;
  initial?: Values;
}) {
  const [fields, setFields] = useState<Record<string, Field>>();
  const [values, set] = useState<Values>({});
  const [review, show] = useState<Review>();
  const [busy, wait] = useState(false);
  const [group, tab] = useState("Biography");
  const [error, fail] = useState("");
  const [done, finish] = useState<Export>();
  async function request(action: "fields" | "preview" | Choice) {
    wait(true);
    fail("");
    try {
      const result = await submitEdit(action, {
        version: d.version,
        offset: p.offset,
        playerId: p.playerId,
        values,
        ticket: review?.ticket,
      });
      if (action === "fields") {
        const spec = result as Record<string, Field>;
        setFields(spec);
        if (initial)
          set(
            Object.fromEntries(
              Object.entries(initial).filter(
                ([key, value]) => spec[key] && spec[key].value !== value,
              ),
            ),
          );
      }
      if (action === "preview") show(result as Review);
      if (action === "export" || action === "overwrite") {
        finish(result as Export);
        show(undefined);
        set({});
      }
    } catch (e) {
      fail(String(e));
      show(undefined);
    } finally {
      wait(false);
    }
  }
  function update(key: string, v: Value) {
    if (!fields) return;
    const next = { ...values };
    if (fields[key].value === v) delete next[key];
    else next[key] = v;
    // An X-Factor and its tier always change together.
    const slot = key.match(/^xf_(id|tier)_(\d)$/);
    if (slot) {
      const none = Object.entries(fields["xf_id_" + slot[2]].choices ?? {}).find(([, label]) => label === "None")?.[0];
      const now = (k: string) => Number(next[k] ?? fields[k].value);
      const put = (k: string, value: number) => { if (fields[k].value === value) delete next[k]; else next[k] = value; };
      const [ability, tier] = ["xf_id_" + slot[2], "xf_tier_" + slot[2]];
      if (slot[1] === "id") put(tier, now(ability) === Number(none) ? 0 : now(tier) || 1);
      else if (!now(tier)) put(ability, Number(none));
    }
    set(next);
    show(undefined);
    finish(undefined);
  }
  const read = (key: string) => Number(values[key] ?? fields?.[key]?.value ?? 0);
  /** Hide seasons past the end of the deal, and list sizes without a modified clause. */
  function applies(key: string) {
    const year = key.match(/^clause_(?:teams_)?(\d)$/)?.[1];
    if (!year) return true;
    if (+year >= read("term") + (p.file.extension?.term ?? 0)) return false;
    return !key.includes("teams") || [1, 2].includes(read("clause_" + year));
  }
  const count = Object.keys(values).length;
  return (
    <section className="editbox" data-dirty={!!count} aria-busy={busy}>
      <div className="flex gap-4 items-center justify-between">
        <strong>Player editor {count > 0 && " · " + count + " pending"}</strong>
        {!fields ? (
          <button
            className="primary"
            disabled={busy}
            onClick={() => request("fields")}
          >
            Edit player
          </button>
        ) : (
          <button
            disabled={busy}
            onClick={() => {
              if (count && !window.confirm("Discard pending player edits?"))
                return;
              show(undefined);
              set({});
              setFields(undefined);
              fail("");
            }}
          >
            Discard & close editor
          </button>
        )}
      </div>
      {fields && (
        <>
          <p>
            Review edits before saving to {d.slot} or exporting a separate copy.
          </p>
          <div className="tools">
            {[...new Set(Object.values(fields).map((f) => f.group))].map(
              (g) => (
                <button
                  key={g}
                  disabled={busy}
                  className={group === g ? "primary" : ""}
                  onClick={() => tab(g)}
                >
                  {g}
                </button>
              ),
            )}
          </div>
          {group === "Equipment" && (
            <p>
              Experimental skater equipment. Only tested options are available.
              Gloves, sticks, skates and other unmapped gear remain locked.
            </p>
          )}
          {group === "Contract" && (
            <p>
              Use $5,000 increments. Payroll validation applies. Terms and
              contract types are experimental. Set a clause for each season. A
              modified clause also stores the number of clubs on its list. The
              game may recalculate totals after loading.
            </p>
          )}
          {group === "X-Factors" && (
            <p>
              Up to three abilities, each with its own tier. The game stores
              these per player, so they do not follow from the ratings.
            </p>
          )}
          {group === "Attributes" && (
            <p>
              Stored overall is read-only. Attribute changes may leave overall
              and category stars unchanged. Trade value and development effects
              remain unverified.
            </p>
          )}
          {group === "Role" && (
            <p>
              Position changes stay within the same skater or goalie group.
              Older players may show Exact in the game. Fighting tendency is
              saved, but its effect on gameplay is unverified.
            </p>
          )}
          {group === "Portrait" && (
            <p>
              These are game portrait IDs, separate from local profile photos.
            </p>
          )}
          <div className="editgrid">
            {Object.entries(fields)
              .filter(([k, f]) => f.group === group && applies(k))
              .map(([k, f]) => {
                const v = values[k] ?? f.value;
                return (
                  <label key={k} className={k in values ? "modified" : ""}>
                    {f.label}
                    {k in values && (
                      <small>
                        Saved · {f.choices?.[Number(f.value)] ?? f.value}
                      </small>
                    )}
                    {f.choices ? (
                      <select
                        disabled={busy}
                        value={v}
                        onChange={(e) => update(k, +e.target.value)}
                      >
                        {Object.entries(f.choices).map(([id, label]) => (
                          <option key={id} value={id}>
                            {label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        disabled={busy || k === "active_overall"}
                        type={typeof f.value === "string" ? "text" : "number"}
                        min={f.min}
                        max={f.max}
                        step={f.step}
                        value={v}
                        onChange={(e) =>
                          update(
                            k,
                            typeof f.value === "string" || e.target.value === ""
                              ? e.target.value
                              : +e.target.value,
                          )
                        }
                      />
                    )}
                    {k in values && (
                      <button
                        disabled={busy}
                        onClick={() => update(k, f.value)}
                      >
                        Undo
                      </button>
                    )}
                  </label>
                );
              })}
          </div>
          <div className="tools">
            <button
              disabled={!count || busy}
              onClick={() => {
                set({});
                show(undefined);
              }}
            >
              Reset all
            </button>
            <button
              className="primary"
              disabled={!count || busy}
              onClick={() => request("preview")}
            >
              Review changes ({count})
            </button>
          </div>
          {review && (
            <>
              <h2>Review · {p.name}</h2>
              {review.changes.map((c) => (
                <div key={c.label} className="event">
                  {c.label}　{c.before} → <b>{c.after}</b>
                </div>
              ))}
              <p>
                Linked updates · {review.base} base or limit values ·{" "}
                {review.growth} growth values · {review.mirrors} overall mirrors
                · {review.payroll} payroll records
              </p>
              {(review.base > 0 || review.growth > 0) && (
                <p>
                  Base or growth records will change. Blue Line cannot predict
                  the next overall rating or trade value.
                </p>
              )}
              <SaveActions
                d={d}
                busy={busy}
                save={request}
                cancel={() => show(undefined)}
              />
            </>
          )}
        </>
      )}
      {busy && (
        <p role="status">
          {review
            ? "Saving and verifying changes. Keep Blue Line open."
            : "Checking save and field mappings…"}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {done && (
        <p role="status">
          Verified {done.checksums} table checksums. Export and paired backup
          saved in {done.folder}. The active slot is unchanged. For an active
          manual slot, use Results → Apply latest export.
        </p>
      )}
    </section>
  );
}
