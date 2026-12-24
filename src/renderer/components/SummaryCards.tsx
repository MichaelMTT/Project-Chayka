export function cards(values: Record<string, string | number>) {
  return (
    <section className="summary">
      {Object.entries(values).map(([label, v]) => (
        <div key={label}>
          <p>{label}</p>
          <h2>{v}</h2>
        </div>
      ))}
    </section>
  );
}
