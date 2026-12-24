import { useEffect, useState } from "react";
import type { Player } from "../types";
import { equipment } from "../models/equipmentRows.mjs";
export function ProfileEquipment({
  p,
  version,
}: {
  p: Player;
  version: string;
}) {
  const [rows, set] = useState<string[][] | null>();
  useEffect(() => {
    let active = true;
    set(undefined);
    window.ice
      .edit("fields", {
        version,
        offset: p.offset,
        playerId: p.playerId,
        values: {},
      })
      .then((data) => equipment(data as Parameters<typeof equipment>[0]))
      .then((items) => {
        if (active) set(items);
      })
      .catch(() => {
        if (active) set(null);
      });
    return () => {
      active = false;
    };
  }, [p, version]);
  return (
    <section aria-label="Abilities and gear">
      <h3>Abilities and gear</h3>
      <p>Saved values only · Read only</p>
      {rows?.length ? (
        <dl>
          {rows.map(([label, text]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p role="status">
          {rows === undefined
            ? "Reading saved values…"
            : rows === null
              ? "Could not read this player. Reopen the franchise."
              : "No recognized abilities or gear available for this player."}
        </p>
      )}
    </section>
  );
}
