import { createRoot } from "react-dom/client";
import "@fontsource-variable/manrope";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-800.css";
// The same theme layers as the 2.0.0 companion, in the same order.
import "../styles/style.css";
import "../styles/franchise.css";
import "../styles/workspace-theme.css";
import "../styles/blue-line-design.css";
import "../styles/broadcast.css";
import "../styles/arena.css";
import "../styles/rink.css";
import "./sim.css";
import { App } from "./App";
import { pooled } from "./engine/pool.mts";
import { engine, registerEngine } from "./engine/registry.mts";

registerEngine(
  pooled(
    engine(),
    () => new Worker(new URL("./engine/worker.mts", import.meta.url), { type: "module" }),
  ),
);

createRoot(document.getElementById("root")!).render(<App />);
