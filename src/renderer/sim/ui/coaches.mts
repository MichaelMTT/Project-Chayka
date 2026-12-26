import { plain } from "../franchise/art.mts";
import { parseCsv } from "../franchise/importer.mts";
import type { Staff } from "../franchise/types.mts";

/** Photos of head coaches by name, from data/coaches.csv. A name two coaches share is left out. */
export function coachFaces(csv: string | undefined): Map<string, string> {
  const out = new Map<string, string>(),
    twice = new Set<string>();
  const [head = [], ...rows] = csv ? parseCsv(csv) : [];
  const [first, last, photo] = ["first_name", "last_name", "portrait_file"].map((k) =>
    head.indexOf(k),
  );
  for (const r of rows) {
    const file = r[photo] ?? "",
      name = plain((r[first] ?? "") + (r[last] ?? ""));
    if (!name || !/^portraits\/[^\\:]+\.(png|jpe?g)$/i.test(file) || file.split("/").includes(".."))
      continue;
    if (out.has(name) && out.get(name) !== file) twice.add(name);
    out.set(name, file);
  }
  for (const name of twice) out.delete(name);
  return out;
}
/** Only head coaches carry the name of a real one. Everyone else is invented. */
export const coachFace = (faces: Map<string, string>, s: Pick<Staff, "name" | "role">) =>
  s.role === "Head coach" ? faces.get(plain(s.name)) : undefined;
