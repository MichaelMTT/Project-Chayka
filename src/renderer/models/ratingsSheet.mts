type Skater = {
  offset: number;
  playerId: number;
  name: string;
  position: string;
  bio: { attributes: Record<string, number> };
};

const header = "Snapshot,Record,Player,Attribute,Current,Proposed";

function identity(version: string, p: Skater, attr: string) {
  const current = p.bio.attributes[attr];
  if (p.position === "G" || attr === "Overall" || !Number.isInteger(current))
    throw new Error("Choose an available skater attribute.");
  // Prefix text cells so spreadsheet apps cannot interpret names as formulas.
  return [
    "save-" + version,
    "id-" + p.offset + "-" + p.playerId,
    "Player " + p.name.replace(/[,\r\n\t]/g, " ").trim(),
    attr,
    String(current),
  ];
}

export function template(version: string, selected: Skater[], attr: string) {
  return [
    header,
    ...selected.map((p) => {
      const cells = identity(version, p, attr);
      return [...cells, cells[4]].join(",");
    }),
  ].join("\r\n");
}

export function parseRatings(
  text: string,
  version: string,
  selected: Skater[],
  attr: string,
) {
  const [first, ...lines] = text
    .replace(/^\uFEFF/, "")
    .trimEnd()
    .split(/\r?\n/);
  const separator = first.includes("\t") ? "\t" : ",";
  if (first !== header.replaceAll(",", separator))
    throw new Error(
      "Keep the template header. Paste comma or tab separated cells.",
    );
  if (!lines.length || lines.length !== selected.length || lines.length > 50)
    throw new Error("Include one row per selected skater (1–50).");
  const pending = new Map(
    selected.map((p) => {
      const cells = identity(version, p, attr);
      return [cells.join(separator), p] as const;
    }),
  );
  const values = new Map<number, number>();
  lines.forEach((line, i) => {
    const cells = line.split(separator);
    const proposed = cells.pop() ?? "";
    const key = cells.join(separator);
    const player = pending.get(key);
    if (!player)
      throw new Error(
        "Row " +
          (i + 2) +
          " is duplicated or no longer matches. Generate a fresh template.",
      );
    if (!/^[1-9][0-9]?$/.test(proposed))
      throw new Error("Row " + (i + 2) + " needs a whole rating from 1 to 99.");
    pending.delete(key);
    values.set(player.offset, Number(proposed));
  });
  return values;
}
