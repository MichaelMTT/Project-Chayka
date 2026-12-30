/** Draws faces away from the page, one after another. The shapes and pictures are part of this file. */
import shapes from "./data/heads.bin?url&inline";
import { HeadPainter, type Drawn, type View } from "./draw";
import { HeadModel } from "./model";

export type Job = { id: number; drawn: Drawn; view: View };
export type Done = { id: number; picture?: ImageBitmap; error?: string };

const pictures = import.meta.glob<string>("./data/*.webp", {
  query: "?url&inline",
  import: "default",
  eager: true,
});
const bytes = (url: string) =>
  Uint8Array.from(atob(url.slice(url.indexOf(",") + 1)), (c) => c.charCodeAt(0));
let painter: HeadPainter | undefined;
const start = () =>
  (painter ??= new HeadPainter(
    new OffscreenCanvas(8, 8),
    new HeadModel(bytes(shapes).buffer),
    (name) =>
      createImageBitmap(
        new Blob([bytes(pictures[`./data/${name}.webp`])], { type: "image/webp" }),
        {
          premultiplyAlpha: "none",
          colorSpaceConversion: "none",
          imageOrientation: "flipY",
        },
      ),
  ));
const answer = (d: Done, move: Transferable[] = []) =>
  (self as unknown as { postMessage: (d: Done, move: Transferable[]) => void }).postMessage(
    d,
    move,
  );

let line = Promise.resolve();
self.onmessage = ({ data }: MessageEvent<Job>) => {
  line = line.then(async () => {
    try {
      const picture = await start().draw(data.drawn, data.view);
      answer({ id: data.id, picture }, [picture]);
    } catch (e) {
      answer({ id: data.id, error: e instanceof Error ? e.message : String(e) });
    }
  });
};
