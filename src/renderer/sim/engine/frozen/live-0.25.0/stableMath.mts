// Fixed arithmetic for the simulation only. A one-bit change in steering can
// change which branch consumes the next random draw (see #169).
// Taylor coefficients for sin(r)/r and cos(r), |r| <= pi/4.
const odd = [
  1,
  -1 / 6,
  1 / 120,
  -1 / 5040,
  1 / 362880,
  -1 / 39916800,
  1 / 6227020800,
  -1 / 1307674368000,
  1 / 355687428096000,
];
const even = [
  1,
  -1 / 2,
  1 / 24,
  -1 / 720,
  1 / 40320,
  -1 / 3628800,
  1 / 479001600,
  -1 / 87178291200,
  1 / 20922789888000,
];

function wave(x: number, offset: number) {
  // Split pi/2 so the first product is exact for game-sized phases.
  // Reduce exceptionally long overtime phases before multiplying.
  if (!Number.isFinite(x)) return NaN;
  if (Math.abs(x) > 524288) x %= 2 * Math.PI;
  const n = Math.round(x * (2 / Math.PI));
  const r = x - n * 1.5707963267341256 - n * 6.077100506506192e-11;
  const quadrant = (n + offset) & 3;
  const terms = quadrant & 1 ? even : odd;
  const square = r * r;
  let value = terms[8];
  for (let i = 7; i >= 0; i--) value = value * square + terms[i];
  if (!(quadrant & 1)) value *= r;
  return quadrant >= 2 ? -value : value;
}
export const sine = (phase: number) => (phase === 0 ? phase : wave(phase, 0));
export const cosine = (phase: number) => wave(phase, 1);

// atan2(abs(y),x) for finite rink coordinates. Reduce to [0,pi/4],
// then halve the angle twice before the alternating arctangent series.
export function netAngle(y: number, x: number) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return NaN;
  y = Math.abs(y);
  const a = Math.abs(x);
  if (y === 0) return x < 0 || Object.is(x, -0) ? Math.PI : 0;
  let t = Math.min(y, a) / Math.max(y, a);
  for (let i = 0; i < 2; i++) t /= 1 + Math.sqrt(1 + t * t);
  let sum = 1 / 23;
  for (let k = 21; k >= 1; k -= 2) sum = 1 / k - t * t * sum;
  const angle = 4 * t * sum;
  const acute = y > a ? Math.PI / 2 - angle : angle;
  return x < 0 ? Math.PI - acute : acute;
}

// Only the clamped logistic is needed. Outside [-6,1] the bound
// is already certain. Evaluate exp(-z/16) then square four times.
export function shotProbability(z: number) {
  if (z <= -6) return 0.003;
  if (z >= 1) return 0.7;
  let e = 1;
  for (let i = 14; i >= 1; i--) e = 1 - ((z / 16) * e) / i;
  for (let i = 0; i < 4; i++) e *= e;
  return Math.max(0.003, Math.min(0.7, 1 / (1 + e)));
}
