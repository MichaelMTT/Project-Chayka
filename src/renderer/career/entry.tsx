import { createRoot } from "react-dom/client";
import "@fontsource-variable/manrope";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-800.css";
import "../styles/blue-line-design.css";
import "./career.css";
import "./match.css";
import { Standalone } from "./Career";
createRoot(document.getElementById("root")!).render(<Standalone />);
