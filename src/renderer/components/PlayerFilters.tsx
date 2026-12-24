export function Filters({
  label,
  values,
  value,
  set,
  names = {},
}: {
  label: string;
  values: string[];
  value: string;
  set: (s: string) => void;
  names?: Record<string, string>;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      {values.map((v) => (
        <option key={v} value={v}>{names[v] ?? v}</option>
      ))}
    </select>
  );
}

export function search(q: string, set: (q: string) => void) {
  return (
    <input
      type="search"
      aria-label="Player search"
      placeholder="Find a player"
      value={q}
      onChange={(e) => set(e.target.value)}
    />
  );
}
