// Test-only, fixed synthetic neutral-look protocol. One latent shift, not a player rating.
// Binomial observations from independent equivalent opportunities with known reference.
export function infer(player, sample) {
  if (
    !sample ||
    sample.protocol !== "synthetic-neutral-look-v1" ||
    Object.keys(sample).sort().join() !== "looks,protocol,shots" ||
    !Number.isSafeInteger(sample.looks) ||
    !Number.isSafeInteger(sample.shots) ||
    sample.looks < 0 ||
    sample.shots < 0 ||
    sample.shots > sample.looks ||
    sample.looks > 100000
  )
    throw Error("Invalid controlled sample");
  const { looks, shots } = sample;
  const grid = Array.from({ length: 21 }, (_, i) => {
    const d = i - 10,
      p = 0.1 + 0.0025 * d;
    return { d, log: shots * Math.log(p) + (looks - shots) * Math.log1p(-p) - 0.5 * (d / 5) ** 2 };
  });
  const peak = Math.max(...grid.map((g) => g.log));
  const weights = grid.map((g) => Math.exp(g.log - peak)),
    sum = weights.reduce((a, b) => a + b);
  function q(level) {
    let cumulative = 0;
    return grid.find((g, i) => (cumulative += weights[i]) >= sum * level).d;
  }
  const low = q(0.05),
    high = q(0.95),
    delta = q(0.5);
  const input =
    low <= 0 && high >= 0
      ? null
      : { version: 1, player, change: { id: "skater.shotVolume", origin: "synthetic", delta } };
  return { low, high, delta, input };
}
