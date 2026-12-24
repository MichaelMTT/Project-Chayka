import { useEffect, useState } from "react";
import { Crest } from "../components/Artwork";
import { PhotoControls } from "../components/PhotoControls";
import { WorkspaceDialog } from "../components/WorkspacePanels";
import { useMediaRevision } from "../state/mediaCache";
import type { League } from "../types";

export function Settings({ franchiseSlots, d }: { franchiseSlots?: React.ReactNode; d?: League }) {
  const [editMode, setEditMode] = useState(() => sessionStorage.getItem("blue-edit-mode") === "on");
  const [confirmEdit, setConfirmEdit] = useState(false);
  function changeEditMode(enabled: boolean) {
    if (enabled) sessionStorage.setItem("blue-edit-mode", "on");
    else sessionStorage.removeItem("blue-edit-mode");
    setEditMode(enabled);
    setConfirmEdit(false);
  }
  const [update, setUpdate] =
    useState<Awaited<ReturnType<typeof window.ice.updates>>>();
  useEffect(() => {
    const poll = () => window.ice.updates("status").then(setUpdate);
    poll();
    const handle = setInterval(poll, 1000);
    return () => clearInterval(handle);
  }, []);
  const [paths, set] = useState({ game: "", saves: "", faceoff: "" });
  const [error, warn] = useState("");
  async function change(key?: string) {
    try {
      warn("");
      set(await window.ice.locations(key));
      if (key) window.dispatchEvent(new Event("blue-locations"));
    } catch (e) {
      warn(String(e));
    }
  }
  useEffect(() => {
    change();
  }, []);
  return (
    <main className="work viewport-workspace settings-workspace">
      <h1>Settings</h1>
      {franchiseSlots && <WorkspaceDialog label="Franchise saves">{franchiseSlots}</WorkspaceDialog>}
      {d && <WorkspaceDialog label="Artwork sources"><PhotoControls /><Gallery d={d} /></WorkspaceDialog>}
      <div className="settings-layout">
      <section className="settings-group">
      <h2>Edit mode</h2>
      <p>{editMode ? "Player editing is enabled for this session." : "Player profiles open in view mode."}</p>
      {editMode ? <button onClick={() => changeEditMode(false)}>Exit edit mode</button> : confirmEdit ?
        <div className="tools"><button onClick={() => changeEditMode(true)}>Confirm edit mode</button><button onClick={() => setConfirmEdit(false)}>Cancel</button></div> :
        <button onClick={() => setConfirmEdit(true)}>Enter edit mode</button>}
      </section>
      {update && <section className="settings-group">
        <>
          <h2>Blue Line {update.current}</h2>
          <p>
            Automatic checks run at startup and every six hours. Private
            releases require a signed-in GitHub CLI or Git for Windows account
            with repository access.
          </p>
          <p>
            {update.info} {update.available && " · " + update.available}{" "}
            {update.info.startsWith("Downloading") && update.percent + "%"}
          </p>
          <div className="tools">
            <button onClick={() => window.ice.updates("check").then(setUpdate)}>
              Check for updates
            </button>
            {update.available && (
              <button
                onClick={() =>
                  window.ice
                    .updates(update.ready ? "install" : "download")
                    .then(setUpdate)
                }
              >
                {update.ready ? "Install and restart" : "Download"}
              </button>
            )}
          </div>
          {update.notes && (
            <WorkspaceDialog label="Release notes">
              <p className="releaseNotes">{update.notes}</p>
            </WorkspaceDialog>
          )}
        </>
      </section>}
      <section className="settings-group settings-folders"><h2>Local folders</h2>
      <p>
        Choose the game installation for media and the parent of your BeAGM
        slots. Artwork is indexed when you open a franchise. Use Artwork sources to
        refresh it manually.
      </p>
      {(["faceoff", "game", "saves"] as const).map((k) => (
        <div key={k} className="tools">
          <button onClick={() => change(k)}>
            Choose{" "}
            {k === "faceoff"
              ? "Faceoff (RC15)"
              : k === "game"
                ? "game"
                : "save"}{" "}
            folder
          </button>
          <code>{paths[k] || "Not set"}</code>
        </div>
      ))}
      <button onClick={() => change("defaults")}>
        Restore Faceoff defaults
      </button>
      <p role="alert">{error}</p>
      </section>
      </div>
    </main>
  );
}

type Art = { name: string; id: string; width: number; height: number };

function Gallery({ d }: { d: League }) {
  const rev = useMediaRevision((s) => s.rev);
  const [items, load] = useState<Art[]>([]);
  const [logos, list] = useState<number[]>([]);
  const [image, view] = useState("");
  const [page, turn] = useState(0);
  const [error, warn] = useState("");
  useEffect(() => {
    window.ice
      .gallery()
      .then((v) => load(v as Art[]))
      .catch((e) => warn(String(e)));
    window.ice.gallery("logos").then((v) => list(v as number[]));
  }, [rev]);
  return (
    <section className="guide">
      <h2>Game artwork</h2>
      <div className="tools">
        {items.map((a) => (
          <button
            key={a.name}
            onClick={async () => {
              try {
                view((await window.ice.gallery(a.id)) as string);
              } catch (e) {
                warn(String(e));
              }
            }}
          >
            {a.name} · {a.width} × {a.height}
          </button>
        ))}
      </div>
      {image && (
        <img
          src={image}
          alt="Selected game artwork"
          style={{ maxHeight: 440 }}
        />
      )}
      <p>{error}</p>
      <details>
        <summary>All decoded crests · {logos.length}</summary>
        <div className="clubs">
          {logos.slice(page * 30, page * 30 + 30).map((id) => (
            <div key={id}>
              <Crest d={d} team={-1} art={id} />
              Art {id}
            </div>
          ))}
        </div>
        <button disabled={!page} onClick={() => turn(page - 1)}>
          Previous
        </button>
        <button
          disabled={(page + 1) * 30 >= logos.length}
          onClick={() => turn(page + 1)}
        >
          Next
        </button>
      </details>
    </section>
  );
}
