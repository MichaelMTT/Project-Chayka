const labels = {
  helmet: "Helmet",
  jersey_tuck: "Jersey tuck",
  shoulder_pads: "Shoulder pads",
  elite_edges_tier: "Elite Edges (experimental)",
};
type Field = { value: number; choices?: Record<number, string> };
export function equipment(fields: Record<string, Field>) {
  const rows: string[][] = [];
  for (const [key, label] of Object.entries(labels)) {
    const f = fields[key];
    if (!f || !Number.isInteger(f.value)) continue;
    const text = f.choices?.[f.value];
    if (typeof text === "string" && text.trim()) rows.push([label, text]);
  }
  return rows;
}
