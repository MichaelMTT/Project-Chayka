import { useEffect, useState } from "react";
import {
  listCareerIndex,
  forgetCareer,
  resetCareerIndex,
  loadLeague,
  type Saved,
  type CareerEntry,
} from "../franchise/storage.mts";
import { askFirst, enter, fail, openPlayer } from "../ui/store";
import { CareerBoard } from "./CareerBoard";

export function CareerHub({ saved, onBack }: { saved: Saved[]; onBack: () => void }) {
  const [entries, setEntries] = useState<CareerEntry[] | null>(null);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setError(false);
    listCareerIndex(saved).then(
      (rows) => {
        if (active) setEntries(rows);
      },
      () => {
        if (active) setError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [saved, revision]);
  const refresh = () => setRevision((n) => n + 1);
  function clear(id?: string) {
    askFirst({
      text:
        (id === undefined
          ? "Reset all My Career history on this computer?"
          : "Forget this career's history on this computer?") +
        " Saves and backups stay intact. Saving again adds the history available in that save. Deleted careers cannot be recovered.",
      yes: id === undefined ? "Reset history" : "Forget history",
      run: async () => {
        if (id === undefined) await resetCareerIndex();
        else await forgetCareer(id);
        setEntries(null);
        refresh();
      },
    });
  }
  async function open(id: string, playerId?: string) {
    try {
      const l = await loadLeague(id);
      if (playerId && !l.players[playerId]) throw Error("This player is no longer in that save.");
      enter(l);
      if (playerId) openPlayer(playerId);
    } catch {
      fail(
        Error(
          playerId
            ? "This player is unavailable. Open the career to review its history."
            : "The save is unavailable. Return to the menu to check its backups.",
        ),
      );
    }
  }
  if (error || !entries)
    return (
      <main className="work fx-page">
        <h1>My Career</h1>
        <p role="status">
          {error
            ? "Career history could not be read. Your saves have not changed."
            : "Reading local history..."}
        </p>
        <div>
          <button autoFocus onClick={onBack}>
            Back to menu
          </button>
          {error && <button onClick={refresh}>Try again</button>}
        </div>
      </main>
    );
  return (
    <CareerBoard
      entries={entries}
      saved={saved}
      onBack={onBack}
      onForget={clear}
      onReset={() => clear()}
      onOpen={open}
    />
  );
}
