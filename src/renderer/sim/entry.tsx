import { createRoot } from "react-dom/client";
import "./fonts.css";
// Theme layers. Later ones override earlier ones, so the order matters.
import "../styles/style.css";
import "../styles/franchise.css";
import "../styles/workspace-theme.css";
import "../styles/blue-line-design.css";
import "../styles/broadcast.css";
import "../styles/arena.css";
import "../styles/rink.css";
import "./sim.css";
import "./layout.css";
import "./night.css";
import "./event.css";
import "./game.css";
import "./coach.css";
import { App } from "./App";
import { readArt } from "./ui/art";
import { restWhile } from "./heads/studio";
import { useFranchise } from "./ui/store";
import { pooled } from "./engine/pool.mts";
import { engine, registerEngine } from "./engine/registry.mts";

registerEngine(
  pooled(
    engine(),
    () => new Worker(new URL("./engine/worker.mts", import.meta.url), { type: "module" }),
  ),
);

// A live game comes first.
restWhile(() => !!useFranchise.getState().open);
readArt()
  .catch((e) => console.warn("The art folder could not be read.", e))
  .finally(() => createRoot(document.getElementById("root")!).render(<App />));
