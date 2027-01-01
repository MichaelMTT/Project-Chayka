import { gmNations } from "../franchise/managers.mts";
import { useState, type CSSProperties, type ReactNode } from "react";
import type { GM } from "../franchise/managers.mts";
import {
  aged,
  beards,
  brows,
  clothes,
  eyeColors,
  glasses,
  hairColors,
  hairStyles,
  lookOf,
  presets,
  skins,
  sliders,
  type Look,
  type Slider,
} from "../franchise/look.mts";
import { person } from "../franchise/names.mts";
import { Panel } from "./Layout";
import { DrawnFace, CoachPortrait } from "./DrawnFace";
import { Pick, Tabs } from "./parts";

const parts = ["Identity", "Head", "Face", "Hair", "Details"] as const;
type Part = (typeof parts)[number];
const groups: [string, Slider[]][] = [
  ["Shape", ["width", "fullness", "forehead", "cheeks", "jaw", "chin", "chinWidth"]],
  ["Eyes", ["eyes", "gap", "tilt", "lids", "arch"]],
  ["Nose", ["noseWidth", "noseLength", "noseTip", "noseBridge"]],
  ["Mouth", ["mouth", "lips", "smile"]],
  ["Ears and body", ["ears", "earsOut", "neck", "build"]],
];
const firstNames: Record<string, string> = {
  CAN: "Claire Chantal Leah Audrey Maya Renee Simone Vanessa Natalie Dominique",
  USA: "Erin Morgan Sarah Danielle Grace Avery Alexis Rachel",
  SWE: "Linnea Karin Elin Ebba Agnes Anna Sara Sofia",
  FIN: "Aino Sanna Anni Liisa Katja Marja Emilia",
  CZE: "Eva Petra Jana Tereza Alena Lucie Veronika",
  SVK: "Zuzana Ivana Lucia Hana Jana Katarina Martina",
};
function anyone(woman: boolean, nation: string) {
  const { name } = person(Math.random, nation);
  if (!woman) return name;
  const names = (firstNames[nation] ?? firstNames.CAN).split(" ");
  return names[Math.floor(Math.random() * names.length)] + name.slice(name.indexOf(" "));
}
/** Someone to begin with, so the career can start without a word typed */
export function newGM(): GM {
  const { look, age } = presets[Math.floor(Math.random() * presets.length)];
  return {
    name: anyone(look.woman, "CAN"),
    id: crypto.randomUUID(),
    age,
    look: structuredClone(look),
  };
}

function Slide({
  label,
  value,
  from = -5,
  to = 5,
  onChange,
}: {
  label: string;
  value: number;
  from?: number;
  to?: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="ce-slide">
      <span>{label}</span>
      <input
        type="range"
        min={from}
        max={to}
        step={1}
        value={value}
        style={{ "--at": `${((value - from) / (to - from)) * 100}%` } as CSSProperties}
        onChange={(e) => onChange(+e.target.value)}
      />
    </label>
  );
}
function Swatches({
  label,
  list,
  value,
  onChange,
}: {
  label: string;
  list: [name: string, color: string][];
  value: string;
  onChange: (name: string) => void;
}) {
  return (
    <div className="ce-row" role="group" aria-label={label}>
      <h3>{label}</h3>
      <div className="ce-swatches">
        {list.map(([name, color]) => (
          <button
            key={name}
            type="button"
            aria-label={name}
            title={name}
            aria-pressed={name === value}
            style={{ "--of": color } as CSSProperties}
            onClick={() => onChange(name)}
          />
        ))}
      </div>
    </div>
  );
}

/** Shared portrait tools for the manager at the main menu. No staff skills are selected here. */
export function GMEditor({ value: c, onChange }: { value: GM; onChange: (c: GM) => void }) {
  const [part, setPart] = useState<Part>("Identity");
  const { look, age } = c;
  const club = { short: "GM", field: "#163d62", trim: "#e9bb68" };
  const put = (some: Partial<GM>) => onChange({ ...c, ...some }),
    style = (some: Partial<Look>) => put({ look: { ...look, ...some } });
  const of = (l: Look) => ({ look: l, age, field: club.field, trim: club.trim });
  const random = () => {
    const key = String(Math.random()),
      made = aged(lookOf(key, look.wears), age, key);
    put({
      look: look.woman
        ? {
            ...made,
            woman: true,
            beard: "None",
            receding: 0,
            neck: -1,
            jaw: Math.min(0, made.jaw),
            brow: "Soft",
            hair:
              made.hair === "Curly" || made.hair === "Fringe"
                ? made.hair
                : made.width > 0
                  ? "Long"
                  : "Ponytail",
          }
        : made,
    });
  };
  /** A small head for each choice, with everything else as it is now */
  const faces = <T extends string>(
    label: string,
    names: readonly T[],
    value: T,
    change: (v: T) => Partial<Look>,
  ) => (
    <div className="ce-row" role="group" aria-label={label}>
      <h3>{label}</h3>
      <div className="ce-faces">
        {names.map((n) => (
          <button key={n} type="button" aria-pressed={n === value} onClick={() => style(change(n))}>
            <DrawnFace of={of({ ...look, ...change(n) })} size={80} className="ce-face" />
            <span>{n}</span>
          </button>
        ))}
      </div>
    </div>
  );
  const views: Record<Part, ReactNode> = {
    Identity: (
      <>
        <div className="fx-form ce-form">
          <label>
            Name
            <input
              value={c.name}
              maxLength={40}
              autoComplete="off"
              onChange={(e) => put({ name: e.target.value })}
            />
          </label>
          <label>
            Nationality
            <select
              value={c.nation ?? ""}
              onChange={(e) => put({ nation: e.target.value || undefined })}
            >
              <option value="">Not specified</option>
              {Object.entries(gmNations).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Portrait age · {age}
            <input
              type="range"
              min={25}
              max={75}
              value={age}
              onChange={(e) => put({ age: Number(e.target.value) })}
            />
          </label>
          <Pick
            label="Clothes"
            value={look.wears}
            list={clothes}
            onChange={(wears) => style({ wears })}
          />
        </div>
        <p className="fx-muted">
          Your name and portrait appear in new careers. Each club keeps its own coaching staff and
          specialties.
        </p>
      </>
    ),
    Head: (
      <>
        <div className="ce-row" role="group" aria-label="Start from a head">
          <h3>Start from a head</h3>
          <div className="ce-faces" data-big>
            {presets.map((p, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Head ${i + 1}`}
                aria-pressed={
                  JSON.stringify(look) === JSON.stringify({ ...p.look, wears: look.wears })
                }
                onClick={() =>
                  put({
                    look: { ...structuredClone(p.look), wears: look.wears },
                  })
                }
              >
                <DrawnFace
                  of={of({ ...p.look, wears: look.wears })}
                  size={80}
                  className="ce-face"
                />
              </button>
            ))}
          </div>
        </div>
        <Swatches
          label="Skin"
          list={skins.map((s, i) => [`Skin ${i + 1}`, s])}
          value={`Skin ${look.skin + 1}`}
          onChange={(n) => style({ skin: +n.slice(5) - 1 })}
        />
      </>
    ),
    Face: (
      <div className="ce-sliders">
        {groups.map(([name, keys]) => (
          <fieldset key={name}>
            <legend>{name}</legend>
            {keys.map((k) => (
              <Slide
                key={k}
                label={sliders[k]}
                value={look[k]}
                onChange={(v) => style({ [k]: v })}
              />
            ))}
          </fieldset>
        ))}
        <button
          type="button"
          onClick={() =>
            style(Object.fromEntries(Object.keys(sliders).map((k) => [k, 0])) as Partial<Look>)
          }
        >
          Set all to the middle
        </button>
      </div>
    ),
    Hair: (
      <>
        {faces("Style", hairStyles, look.hair, (hair) => ({ hair }))}
        <Swatches
          label="Color"
          list={Object.entries(hairColors)}
          value={look.hairColor}
          onChange={(n) => style({ hairColor: n as Look["hairColor"] })}
        />
        <div className="ce-pair">
          <Slide
            label="Grey"
            from={0}
            to={10}
            value={look.grey}
            onChange={(grey) => style({ grey })}
          />
          <Slide
            label="Receding hairline"
            from={0}
            to={10}
            value={look.receding}
            onChange={(receding) => style({ receding })}
          />
        </div>
      </>
    ),
    Details: (
      <>
        {!look.woman && faces("Beard", beards, look.beard, (beard) => ({ beard }))}
        {faces("Glasses", glasses, look.glasses, (g) => ({ glasses: g }))}
        {faces("Eyebrows", brows, look.brow, (brow) => ({ brow }))}
        <Swatches
          label="Eyes"
          list={Object.entries(eyeColors)}
          value={look.eyeColor}
          onChange={(n) => style({ eyeColor: n as Look["eyeColor"] })}
        />
      </>
    ),
  };
  return (
    <div className="fx-grid ce">
      <section className="ce-stage" aria-label="Your GM" style={{ backgroundColor: club.field }}>
        <CoachPortrait of={of(look)} />
        <div className="ce-plate">
          <strong>{c.name.trim() || "Your name"}</strong>
          <span>General manager{c.nation && " · " + gmNations[c.nation]}</span>
        </div>
        <div className="ce-tools">
          <button type="button" onClick={random}>
            Random face
          </button>
          <button type="button" onClick={() => put({ name: anyone(look.woman, "CAN") })}>
            Random name
          </button>
        </div>
      </section>
      <Panel
        className="ce-panel"
        title={<Tabs label="Your GM" list={parts} value={part} onChange={setPart} />}
      >
        {views[part]}
      </Panel>
    </div>
  );
}
