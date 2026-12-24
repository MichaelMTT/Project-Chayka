export function Filters({
  label,
  values,
  value,
  set,
}: {
  label: string;
  values: string[];
  value: string;
  set: (s: string) => void;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      {values.map((v) => (
        <option key={v}>{v}</option>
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
