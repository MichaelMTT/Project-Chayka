import { useEffect, useState } from "react";
import type { BackupInfo } from "../franchise/backups.mts";
import { longDate } from "../franchise/core.mts";
import { listBackups } from "../franchise/storage.mts";
import { Sure } from "./Sure";
import { fail, goBackTo } from "./store";

const why = {
  calendar: "",
  replaced: ", before a file replaced it",
  appointment: ", before changing clubs",
  converted: ", as the earlier version of Project Chayka left it",
  restored: ", before going back to a copy",
};
/** Earlier copies of one career */
export function Backups({ id, open }: { id: string; open?: boolean }) {
  const [list, setList] = useState<BackupInfo[]>([]);
  useEffect(() => void listBackups(id).then(setList, fail), [id]);
  if (!list.length)
    return open ? <span className="fx-muted">There are no earlier copies.</span> : null;
  return (
    <details open={open}>
      <summary>Earlier copies ({list.length})</summary>
      <ul className="fx-list">
        {list.map((b) => (
          <li key={b.key}>
            <span>
              {longDate(b.date)}, {b.phase.toLowerCase()}
              {why[b.why]}
            </span>
            <Sure
              ask={`Go back to ${longDate(b.date)}? The career as it is now is kept as a copy.`}
              yes="Go back"
              run={() => void goBackTo(b.key)}
            >
              Go back to this
            </Sure>
          </li>
        ))}
      </ul>
    </details>
  );
}
