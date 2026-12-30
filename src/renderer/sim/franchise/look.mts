import { trait } from "./form.mts";

/**
 * What a drawn person looks like. The coach editor and the faces of invented people use the same list, and
 * nothing here says how it is drawn: heads/style.ts does that. A look never says anything about a rating or
 * a nation.
 */
export const skins = [
  "#e6b79c",
  "#dfae8e",
  "#d7a380",
  "#cf9973",
  "#bf8862",
  "#a8724e",
  "#8d5b3e",
  "#724631",
  "#5a3627",
  "#45291f",
] as const;
export const hairColors = {
  Black: "#15110f",
  "Dark brown": "#2e1e16",
  Brown: "#4c3122",
  "Light brown": "#73502f",
  "Dark blond": "#98754a",
  Blond: "#c09a5e",
  Red: "#8a3d1c",
} as const;
export const eyeColors = {
  "Dark brown": "#33200f",
  Brown: "#5a3a1e",
  Hazel: "#6e5a2c",
  Green: "#5c7355",
  Blue: "#54748f",
  "Light blue": "#7f9cae",
  Grey: "#737d84",
} as const;
export const hairStyles = [
  "Shaved",
  "Buzz cut",
  "Crew cut",
  "Fade",
  "Side part",
  "Swept back",
  "Volume",
  "Messy",
  "Fringe",
  "Curly",
  "Afro",
  "Hockey flow",
  "Slicked back",
  "Ponytail",
  "Long",
] as const;
export const beards = [
  "None",
  "Stubble",
  "Heavy stubble",
  "Mustache",
  "Goatee",
  "Short beard",
  "Full beard",
  "Playoff beard",
] as const;
export const brows = ["Natural", "Soft", "Straight", "Thick", "Bushy"] as const;
export const clothes = ["Suit", "Team sweater"] as const;
export const glasses = ["None", "Black", "Silver", "Brown"] as const;

/** Sliders go from -5 to 5, and 0 is the usual shape. */
export const sliders = {
  width: "Face width",
  fullness: "Fullness",
  forehead: "Forehead",
  cheeks: "Cheekbones",
  jaw: "Jaw",
  chin: "Chin length",
  chinWidth: "Chin width",
  eyes: "Eye size",
  gap: "Eye spacing",
  tilt: "Eye angle",
  lids: "Eyelids",
  arch: "Brow angle",
  noseWidth: "Nose width",
  noseLength: "Nose length",
  noseTip: "Nose tip",
  noseBridge: "Nose bridge",
  mouth: "Mouth width",
  lips: "Lip fullness",
  smile: "Smile",
  ears: "Ear size",
  earsOut: "Ears out",
  neck: "Neck",
  build: "Build",
} as const;
export type Slider = keyof typeof sliders;
export type Look = {
  woman: boolean;
  skin: number;
  /** Tenths of the second and third set of features mixed into the first; ten or less together. */
  mix: [number, number];
  hair: (typeof hairStyles)[number];
  hairColor: keyof typeof hairColors;
  /** 0 none to 10 all */
  grey: number;
  /** How far the hairline has gone back, 0 to 10 */
  receding: number;
  beard: (typeof beards)[number];
  brow: (typeof brows)[number];
  eyeColor: keyof typeof eyeColors;
  glasses: (typeof glasses)[number];
  wears: (typeof clothes)[number];
} & Record<Slider, number>;

/** Takes one of a list by weight, with a number from 0 to 1 */
function by<T extends string>(list: Partial<Record<T, number>>, r: number): T {
  const all = Object.entries(list) as [T, number][];
  let n = r * all.reduce((sum, [, w]) => sum + w, 0);
  return (all.find(([, w]) => (n -= w) < 0) ?? all[all.length - 1])[0];
}
/** Sliders that turn a face odd sooner than the others stay nearer the middle. */
const calm: Partial<Record<Slider, number>> = {
  eyes: 0.5,
  gap: 0.5,
  tilt: 0.6,
  lids: 0.7,
  arch: 0.4,
  noseTip: 0.7,
  noseLength: 0.7,
  forehead: 0.6,
  earsOut: 0.7,
  fullness: 0.7,
  mouth: 0.7,
};
/**
 * The look of an invented person. It follows from the key alone, so it is the same in every session,
 * needs no place in the save, and never moves the random numbers of a career.
 */
export function lookOf(key: string, wears: Look["wears"] = "Team sweater"): Look {
  const r = (n: number) => trait(key, 700 + n);
  // the middle of the range is more common than its ends
  const near = (n: number, most: number) => Math.round((r(n) + r(n + 40) - 1) * 5 * most);
  const kind = by({ first: 62, second: 14, third: 10, mixed: 14 }, r(1));
  const part = Math.round(3 + r(7) * 4),
    mix: Look["mix"] =
      kind === "first"
        ? [0, 0]
        : kind === "second"
          ? [10 - Math.floor(r(7) * 3), 0]
          : kind === "third"
            ? [0, 10 - Math.floor(r(7) * 3)]
            : r(8) < 0.5
              ? [part, 0]
              : [Math.round(part / 2), Math.round(part / 2)];
  const [low, high] = { first: [0, 3.4], second: [5.6, 10], third: [1.5, 5], mixed: [3, 7] }[kind],
    skin = Math.min(9, Math.floor(low + r(6) * (high - low)));
  const dark = kind === "second" || skin > 6,
    light = kind === "first";
  const hairColor = by<Look["hairColor"]>(
    light
      ? {
          Black: 2,
          "Dark brown": 6,
          Brown: 6,
          "Light brown": 5,
          "Dark blond": 4,
          Blond: 3,
          Red: 1.3,
        }
      : kind === "mixed"
        ? { Black: 5, "Dark brown": 4, Brown: 1 }
        : { Black: 9, "Dark brown": 1 },
    r(2),
  );
  const look = {
    woman: false,
    skin,
    mix,
    hairColor,
    grey: 0,
    receding: Math.round(r(9) * 3),
    hair: by<Look["hair"]>(
      dark
        ? { "Buzz cut": 6, Fade: 4, Curly: 4, Afro: 2.5, Shaved: 2 }
        : {
            "Buzz cut": 2,
            "Crew cut": 5,
            Fade: 4,
            "Side part": 4,
            "Swept back": 4,
            Volume: 4,
            Messy: 4,
            Fringe: 2,
            Curly: kind === "third" ? 0.3 : 2,
            "Hockey flow": 3.5,
            "Slicked back": 1,
            Shaved: 0.6,
          },
      r(3),
    ),
    beard: by<Look["beard"]>(
      {
        None: 7,
        Stubble: 7,
        "Heavy stubble": 4,
        Mustache: 1,
        Goatee: 1.2,
        "Short beard": 4,
        "Full beard": 2,
        "Playoff beard": 0.6,
      },
      r(4),
    ),
    brow: by<Look["brow"]>({ Natural: 6, Soft: 1, Straight: 3, Thick: 3, Bushy: 1 }, r(10)),
    eyeColor: by<Look["eyeColor"]>(
      light
        ? { "Dark brown": 1, Brown: 4, Hazel: 2, Green: 2, Blue: 4, "Light blue": 2, Grey: 1.5 }
        : kind === "mixed"
          ? { "Dark brown": 5, Brown: 5, Hazel: 2, Green: 0.7 }
          : { "Dark brown": 7, Brown: 3 },
      r(5),
    ),
    glasses: "None" as Look["glasses"],
    wears,
  };
  const shape = Object.fromEntries(
    (Object.keys(sliders) as Slider[]).map((k, i) => [k, near(11 + i, calm[k] ?? 1)]),
  ) as Record<Slider, number>;
  shape.smile = Math.min(5, Math.max(0, shape.smile + 1));
  shape.neck = Math.min(5, Math.max(0, shape.neck + 2));
  return { ...look, ...shape };
}
/** What age does to a look: less beard on a teenager, and grey hair later */
export function aged(look: Look, age: number, key: string): Look {
  const out = { ...look };
  if (age < 21 && !["None", "Stubble"].includes(out.beard)) out.beard = "Stubble";
  if (age < 19) out.beard = "None";
  if (age < 24) out.receding = 0;
  const turns = 38 + trait(key, 790) * 20;
  out.grey = Math.max(out.grey, Math.min(10, Math.max(0, Math.round((age - turns) / 2))));
  if (age > 40 && !out.woman)
    out.receding = Math.min(10, out.receding + Math.round(((age - 40) / 5) * trait(key, 791) * 2));
  if (age > 45 && trait(key, 792) < 0.3) out.glasses = trait(key, 793) < 0.6 ? "Black" : "Silver";
  return out;
}

/** Heads to start from in the editor. */
export const presets: { look: Look; age: number }[] = (() => {
  const plain = Object.fromEntries(Object.keys(sliders).map((k) => [k, 0])) as Record<
    Slider,
    number
  >;
  const one = (age: number, look: Partial<Look>) => ({
    age,
    look: {
      woman: false,
      skin: 1,
      mix: [0, 0] as [number, number],
      hair: "Side part",
      hairColor: "Brown",
      grey: 0,
      receding: 1,
      beard: "Stubble",
      brow: "Natural",
      eyeColor: "Blue",
      glasses: "None",
      wears: "Suit",
      ...plain,
      smile: 2,
      neck: look.woman ? -1 : 2,
      ...look,
    } as Look,
  });
  return [
    one(46, {
      grey: 2,
      jaw: 3,
      hair: "Swept back",
      eyes: 1,
      lids: 1,
      cheeks: 2,
      noseWidth: 1,
      chinWidth: 1,
      arch: 1,
      mouth: 1,
    }),
    one(39, {
      skin: 7,
      mix: [10, 0],
      hair: "Fade",
      hairColor: "Black",
      beard: "Short beard",
      eyeColor: "Dark brown",
      jaw: 1,
    }),
    one(42, {
      woman: true,
      hair: "Long",
      beard: "None",
      brow: "Soft",
      eyeColor: "Green",
      lips: 2,
      hairColor: "Brown",
      cheeks: 1,
      fullness: 0,
      chin: -1,
      jaw: -2,
      tilt: 1,
      mouth: 2,
      smile: 4,
      noseLength: -1,
    }),
    one(44, {
      skin: 3,
      mix: [0, 10],
      hair: "Crew cut",
      hairColor: "Black",
      beard: "None",
      eyeColor: "Dark brown",
    }),
    one(58, {
      grey: 9,
      receding: 6,
      hair: "Side part",
      beard: "Mustache",
      glasses: "Silver",
      fullness: 2,
      build: 2,
    }),
    one(37, {
      woman: true,
      skin: 6,
      mix: [7, 0],
      hair: "Curly",
      hairColor: "Black",
      beard: "None",
      brow: "Natural",
      eyeColor: "Brown",
      lips: 2,
    }),
    one(41, {
      skin: 2,
      hair: "Slicked back",
      hairColor: "Dark brown",
      beard: "Full beard",
      brow: "Thick",
      eyeColor: "Hazel",
      width: 2,
      jaw: 3,
      chinWidth: 2,
      noseWidth: 2,
      lips: -1,
      tilt: -1,
      cheeks: -1,
      build: 2,
    }),
    one(52, {
      skin: 5,
      mix: [4, 3],
      hair: "Buzz cut",
      hairColor: "Black",
      grey: 5,
      beard: "Goatee",
      eyeColor: "Brown",
      glasses: "Black",
      width: 1,
    }),
    one(40, {
      woman: true,
      skin: 2,
      mix: [0, 10],
      hair: "Ponytail",
      hairColor: "Black",
      beard: "None",
      brow: "Soft",
      eyeColor: "Dark brown",
      arch: -1,
    }),
    one(35, {
      hair: "Messy",
      hairColor: "Brown",
      brow: "Thick",
      skin: 3,
      eyes: 2,
      cheeks: 2,
      jaw: 2,
      lips: 1,
      noseWidth: 2,
      arch: 1,
      eyeColor: "Brown",
      beard: "Heavy stubble",
      chin: 1,
    }),
  ];
})();

const among = (list: readonly string[], v: unknown) => typeof v === "string" && list.includes(v);
const whole = (v: unknown, from: number, to: number) =>
  Number.isInteger(v) && (v as number) >= from && (v as number) <= to;
/** Whether something read from a file is a look that can be drawn */
export function isLook(v: unknown): v is Look {
  const l = v as Look;
  return (
    !!l &&
    typeof l === "object" &&
    typeof l.woman === "boolean" &&
    whole(l.skin, 0, skins.length - 1) &&
    Array.isArray(l.mix) &&
    l.mix.length === 2 &&
    l.mix.every((n) => whole(n, 0, 10)) &&
    l.mix[0] + l.mix[1] <= 10 &&
    whole(l.grey, 0, 10) &&
    whole(l.receding, 0, 10) &&
    among(hairStyles, l.hair) &&
    among(Object.keys(hairColors), l.hairColor) &&
    among(beards, l.beard) &&
    among(brows, l.brow) &&
    among(Object.keys(eyeColors), l.eyeColor) &&
    among(glasses, l.glasses) &&
    among(clothes, l.wears) &&
    (Object.keys(sliders) as Slider[]).every((k) => whole(l[k], -5, 5))
  );
}
