import { Camera, Images } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { refreshMedia, useMediaRevision } from "../state/mediaCache";
import type { Player } from "../types";

function PortraitStudio({
  p,
  version,
  report,
}: {
  p: Player;
  version: string;
  report: (s: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    input = useRef<HTMLInputElement>(null);
  const [photo, show] = useState<ImageBitmap>(),
    [zoom, scale] = useState(1),
    [x, pan] = useState(50),
    [y, tilt] = useState(50),
    [busy, wait] = useState(false);
  useEffect(() => () => photo?.close(), [photo]);
  useEffect(() => {
    if (!photo) return;
    const ctx = canvas.current!.getContext("2d")!;
    const ratio = Math.max(512 / photo.width, 340 / photo.height) * zoom;
    const width = photo.width * ratio,
      height = photo.height * ratio;
    ctx.clearRect(0, 0, 512, 340);
    ctx.drawImage(
      photo,
      ((512 - width) * x) / 100,
      ((340 - height) * y) / 100,
      width,
      height,
    );
  }, [photo, zoom, x, y]);
  async function preview(file?: File) {
    if (!file || busy) return;
    report("");
    wait(true);
    try {
      if (
        !/^image\/(jpeg|png|webp)$/.test(file.type) ||
        file.size > 12 * 1024 * 1024
      )
        throw Error("Choose a PNG, JPEG or WebP image up to 12 MB.");
      const bitmap = await createImageBitmap(file);
      if (bitmap.width * bitmap.height > 40000000) {
        bitmap.close();
        throw Error("Choose an image below 40 megapixels.");
      }
      scale(1);
      pan(50);
      tilt(50);
      show(bitmap);
    } catch (e) {
      report(e instanceof Error ? e.message : "Could not open this image.");
    } finally {
      wait(false);
    }
  }
  async function save() {
    wait(true);
    try {
      const result = await window.ice.photos("upload", p.offset, {
        playerId: p.playerId,
        version,
        png: canvas.current!.toDataURL("image/png"),
      });
      if (!result) throw Error("Reopen the player and try again.");
      refreshMedia();
      report(result);
      show(undefined);
    } catch (e) {
      report(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div
      className="portraitStudio"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void preview(e.dataTransfer.files[0]);
      }}
    >
      <input
        ref={input}
        hidden
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          void preview(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <button disabled={busy} onClick={() => input.current?.click()}>
        <Camera size={15} /> Choose photo
      </button>
      <span> or drop an image · Blue Line only</span>
      {photo && (
        <fieldset disabled={busy}>
          <legend>Preview portrait</legend>
          <canvas
            width={512}
            height={340}
            ref={canvas}
            aria-label="Cropped portrait preview"
          />
          <label>
            Zoom
            <input
              type="range"
              min="1"
              max="4"
              step=".05"
              value={zoom}
              onChange={(e) => scale(+e.target.value)}
            />
          </label>
          <label>
            Horizontal
            <input
              type="range"
              value={x}
              onChange={(e) => pan(+e.target.value)}
            />
          </label>
          <label>
            Vertical
            <input
              type="range"
              value={y}
              onChange={(e) => tilt(+e.target.value)}
            />
          </label>
          <button className="primary" onClick={save}>
            Save portrait
          </button>
          <button onClick={() => show(undefined)}>Cancel</button>
        </fieldset>
      )}
    </div>
  );
}

export function PhotoControls({
  p,
  version,
}: {
  p?: Player;
  version?: string;
}) {
  const [msg, set] = useState("");
  const rev = useMediaRevision((s) => s.rev);
  const [source, identify] = useState("");
  useEffect(() => {
    identify("");
    if (!p || !version) return;
    let active = true;
    window.ice
      .photos("source", p.offset, { playerId: p.playerId, version, png: "" })
      .then((label) => { if (active) identify(label || "Unavailable"); })
      .catch(() => { if (active) identify("Unavailable"); });
    return () => { active = false; };
  }, [p, version, rev]);
  async function change(action: string) {
    try {
      if (action === "game") set("Reading local game portraits...");
      const result = await window.ice.photos(action, p?.offset,
        p && version ? { playerId: p.playerId, version, png: "" } : undefined,
      );
      if (result) {
        refreshMedia();
        set(result);
      }
    } catch (e) {
      set(String(e));
    }
  }
  return (
    <div className="photoTools">
      {p ? (
        <>
          <span role="status">Active source · {source || "Checking…"}</span>
          <small>Custom portraits and resets apply across franchises for this player.</small>
          <PortraitStudio key={version + "." + p.offset} p={p} version={version!} report={set} />
          <button onClick={() => change("reset")}>Reset photo</button>
        </>
      ) : (
        <>
          <button onClick={() => change("game")}>Scan game media</button>
          <button onClick={() => change("folder")}>
            <Images size={17} /> Link photo folder
          </button>
          <button onClick={() => change("unlink")}>Unlink folder</button>
        </>
      )}
      {msg && <span role="status">{msg}</span>}
    </div>
  );
}
