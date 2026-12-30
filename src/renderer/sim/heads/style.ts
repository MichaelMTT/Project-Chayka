/** Turns a look into lengths, combing and shapes the painter understands. */
import {
  eyeColors,
  hairColors,
  skins,
  sliders,
  type Look,
  type Slider,
} from "../franchise/look.mts";
import type { Beard, Cut, Drawn } from "./draw";

// cut: top, sides, back, height of the sides. comb: back, across, part, lift. flow: past the ears, weight, wave.
const cuts: Record<Look["hair"], Cut> = {
  Shaved: { cut: [0.006, 0.006, 0.006, 8.7], comb: [0, 0, 0, 1] },
  "Buzz cut": { cut: [0.045, 0.03, 0.03, 8.6], comb: [0.2, 0, 0, 1] },
  "Crew cut": { cut: [0.17, 0.05, 0.05, 8.5], comb: [-0.3, 0.2, 0, 0.75] },
  Fade: { cut: [0.26, 0.025, 0.025, 8.62], comb: [0.3, 0.45, 0, 0.55] },
  "Side part": { cut: [0.34, 0.1, 0.08, 8.5], comb: [0.35, 1, -0.3, 0.3], curl: [0, 0.35, 1] },
  "Swept back": { cut: [0.42, 0.1, 0.1, 8.5], comb: [1, 0.25, 0, 0.42], curl: [0, 0.5, 1] },
  Volume: { cut: [0.52, 0.07, 0.07, 8.6], comb: [0.75, 0.45, 0, 0.62], curl: [0, 0.6, 1] },
  Messy: {
    cut: [0.39, 0.1, 0.1, 8.45],
    comb: [-0.32, 0.6, 0, 0.51],
    flow: [0, 0, 1],
    curl: [0.35, 1, 0.8],
  },
  Fringe: { cut: [0.4, 0.13, 0.13, 8.45], comb: [-1, 0.35, 0, 0.28], curl: [0, 0.8, 1] },
  Curly: { cut: [0.36, 0.13, 0.13, 8.45], comb: [-0.3, 0.2, 0, 0.85], curl: [1.5, 0.95, 0.55] },
  Afro: { cut: [0.36, 0.26, 0.26, 8.3], comb: [0, 0, 0, 1], curl: [1.8, 0.35, 0.6] },
  "Hockey flow": {
    cut: [0.48, 0.22, 0.51, 8.35],
    comb: [0.95, 0.3, 0, 0.32],
    flow: [1, 0.35, 0.8],
    curl: [0, 0.8, 0.85],
  },
  "Slicked back": {
    cut: [0.42, 0.16, 0.2, 8.4],
    comb: [1, 0, 0, 0.12],
    flow: [1, 0, 0],
    curl: [0, 0.2, 1],
  },
  Ponytail: { cut: [0, 0, 0, 8.5], comb: [0, 0, 0, 0], piece: "ponytail01" },
  Long: { cut: [0, 0, 0, 8.5], comb: [0, 0, 0, 0], piece: "long01" },
};
// length on the cheeks, the chin and the lip, and how low the cheek line is
const growths: Record<Look["beard"], Beard> = {
  None: { length: [0, 0, 0, 0], shadow: 0.08 },
  Stubble: { length: [0, 0, 0, 0], shadow: 0.81 },
  "Heavy stubble": { length: [0.009, 0.01, 0.008, 0.1], shadow: 0.9 },
  Mustache: { length: [0, 0, 0.12, 0], shadow: 0.3 },
  Goatee: { length: [0, 0.1, 0.07, 0], shadow: 0.3 },
  "Short beard": { length: [0.035, 0.065, 0.034, 0.2], shadow: 1 },
  "Full beard": { length: [0.09, 0.16, 0.069, 0.1], shadow: 1 },
  "Playoff beard": { length: [0.24, 0.48, 0.18, 0], shadow: 1 },
};
const brow = { Natural: "12", Soft: "01", Straight: "04", Thick: "08", Bushy: "09" };
const rims = { None: undefined, Black: "#14161a", Silver: "#8d959e", Brown: "#4a2f1d" };
/** How far a full slider goes, where the whole shape would be too much. */
const reach: Partial<Record<Slider, number>> = {
  eyes: 0.7,
  gap: 0.7,
  fullness: 0.6,
  forehead: 0.7,
  noseLength: 0.7,
  noseWidth: 0.8,
  mouth: 0.7,
  smile: 0.55,
  jaw: 0.6,
  width: 0.75,
  chin: 0.7,
  lids: 0.6,
  earsOut: 0.8,
};

export function drawn(look: Look, age: number, cloth: string, trim: string, shirt?: string): Drawn {
  const shape: Record<string, number> = {};
  for (const k of Object.keys(sliders) as Slider[])
    if (k !== "build") shape[k] = (look[k] / 5) * (reach[k] ?? 1);
  const back = look.receding / 10;
  return {
    woman: look.woman ? 1 : 0,
    blend: [look.mix[0] / 10, look.mix[1] / 10],
    age,
    weight: (look.build / 5) * 0.8,
    muscle: look.woman ? 0.3 : 0.75,
    shape,
    tone: skins[look.skin],
    dark: look.skin > 5,
    eye: eyeColors[look.eyeColor],
    hair: cuts[look.hair],
    hairColor: hairColors[look.hairColor],
    grey: look.grey / 10,
    line: [back * 0.5, back, Math.max(0, back - 0.45) * 1.8, look.woman ? 0 : 0.4],
    beard: look.woman ? { length: [0, 0, 0, 0], shadow: 0 } : growths[look.beard],
    brow: brow[look.brow],
    wears: look.wears === "Suit" ? "suit" : "sweater",
    // The editor supplies team colours for its custom sweater and a club tie for its suit.
    cloth: look.wears === "Suit" && !shirt ? "#22262e" : cloth,
    trim: look.wears === "Suit" && !shirt ? cloth : trim,
    shirt: look.wears === "Suit" ? (shirt ?? "#e5e9ef") : undefined,
    glasses: rims[look.glasses],
  };
}
