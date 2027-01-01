import { useState } from "react";
import { shortDate } from "../franchise/core.mts";
import { scoutSecondOpinions, setScoutSecondOpinions } from "../franchise/scouting.mts";
import type { League } from "../franchise/types.mts";
import { Pick } from "../ui/parts";
import { act } from "../ui/store";

export function ScoutOpinions({ l }: { l: League }) {
  const [choice, setChoice] = useState("");
  const scouts = l.staff.filter((s) => s.clubId === l.user && s.role === "Scout");
  const status = scoutSecondOpinions(l);
  const authorized = scouts.find((s) => s.id === status.scoutId);
  const available = scouts.filter((s) => !Object.hasOwn(l.scouting.assigned, s.id));
  const selected = available.some((s) => s.id === choice) ? choice : "";
  const target = status.nextPlayerId ? l.players[status.nextPlayerId] : undefined;

  return (
    <section aria-label="Prospect Watchlist second opinions">
      <h3>Prospect Watchlist second opinions</h3>
      <p className="fx-muted" role="status">
        {authorized && <strong>{authorized.name} authorized. </strong>}
        {status.reason}
        {target && <> Next prospect: {target.name}.</>}
      </p>
      {available.length > 0 ? (
        <div className="fx-actions">
          <Pick
            label="Scout for second opinions"
            value={selected}
            list={["", ...available.map((s) => s.id)]}
            names={Object.fromEntries([
              ["", "Choose a scout"],
              ...available.map((s) => [s.id, s.name]),
            ])}
            onChange={setChoice}
          />
          <button
            type="button"
            disabled={!selected || selected === status.scoutId}
            onClick={() => act((career) => setScoutSecondOpinions(career, selected))}
          >
            Authorize
          </button>
          {authorized && (
            <button
              type="button"
              onClick={() => act((career) => setScoutSecondOpinions(career, null))}
            >
              Revoke permission
            </button>
          )}
        </div>
      ) : scouts.length > 0 ? (
        <p className="fx-muted">Set a scout's assignment to Automatic before authorizing them.</p>
      ) : null}
      {status.visits.length > 0 && (
        <details>
          <summary>Completed second opinions (last 7 days)</summary>
          <ul>
            {status.visits.map(({ date, scoutId, playerId }) => (
              <li key={`${date}-${scoutId}-${playerId}`}>
                <time dateTime={date}>{shortDate(date)}</time>
                {" · "}
                {l.staff.find((s) => s.id === scoutId)?.name ?? "Former scout"}
                {" · "}
                {l.players[playerId]?.name ?? "Former prospect"}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
