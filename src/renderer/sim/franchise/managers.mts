import { isLook } from "./look.mts";
import type { League } from "./types.mts";
export type GM = NonNullable<League["gm"]>;

/** A self-declared profile detail, never an eligibility decision or a coach default. */
export const gmNations: Readonly<Record<string, string>> = {
  ARG: "Argentina",
  AUS: "Australia",
  AUT: "Austria",
  BLR: "Belarus",
  BEL: "Belgium",
  BRA: "Brazil",
  BUL: "Bulgaria",
  CAN: "Canada",
  CHN: "China",
  CRO: "Croatia",
  CZE: "Czechia",
  DEN: "Denmark",
  EST: "Estonia",
  FIN: "Finland",
  FRA: "France",
  GER: "Germany",
  GBR: "Great Britain",
  HUN: "Hungary",
  ISL: "Iceland",
  IND: "India",
  IRL: "Ireland",
  ISR: "Israel",
  ITA: "Italy",
  JPN: "Japan",
  KAZ: "Kazakhstan",
  LAT: "Latvia",
  LTU: "Lithuania",
  MEX: "Mexico",
  NED: "Netherlands",
  NZL: "New Zealand",
  NOR: "Norway",
  POL: "Poland",
  POR: "Portugal",
  ROU: "Romania",
  RUS: "Russia",
  SRB: "Serbia",
  SVK: "Slovakia",
  SLO: "Slovenia",
  RSA: "South Africa",
  KOR: "South Korea",
  ESP: "Spain",
  SWE: "Sweden",
  SUI: "Switzerland",
  TUR: "Türkiye",
  UKR: "Ukraine",
  USA: "United States",
};
export function gmLabel(gm: GM) {
  return gm.nation ? gm.name + " · " + gmNations[gm.nation] : gm.name;
}

export function validGM(value: unknown): value is GM {
  if (!value || typeof value !== "object") return false;
  const gm = value as GM;
  return (
    typeof gm.id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(gm.id) &&
    typeof gm.name === "string" &&
    !!gm.name.trim() &&
    gm.name.length <= 40 &&
    Number.isInteger(gm.age) &&
    gm.age >= 25 &&
    gm.age <= 75 &&
    (gm.nation === undefined ||
      (typeof gm.nation === "string" && Object.hasOwn(gmNations, gm.nation))) &&
    isLook(gm.look)
  );
}

/** Only new franchises inherit a menu profile. Staff and legacy jobs stay intact. */
export function managedBy(l: League, gm: GM | null): League {
  if (!gm) return l;
  if (!validGM(gm) || l.coach || l.gm) throw Error("Choose a valid GM for a new career.");
  return {
    ...l,
    gm: {
      id: gm.id,
      name: gm.name.trim(),
      age: gm.age,
      ...(gm.nation ? { nation: gm.nation } : {}),
      look: structuredClone(gm.look),
    },
  };
}

export type Profiles = { active: string | null; profiles: GM[] };
const key = "chayka.gm.v1";
export function readManagers(): Profiles {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "null");
    if (Array.isArray(data?.profiles)) {
      const profiles: GM[] = data.profiles.filter(validGM);
      return { profiles, active: profiles.some((p) => p.id === data.active) ? data.active : null };
    }
  } catch {
    /* Blocked local storage must not prevent opening existing saves. */
  }
  return { active: null, profiles: [] };
}
export function saveManagers(data: Profiles) {
  localStorage.setItem(key, JSON.stringify(data));
}
