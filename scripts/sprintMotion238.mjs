// Offline source transform only. The host provides labDelta(skater, key)
// in [-1,1] and owns recording, opportunity counts and the engine version.
export function patchMotion(source) {
  const eol = source.includes("\r\n") ? "\r\n" : "\n";
  function swap(before, after) {
    const anchor = before.replaceAll("\n", eol);
    if (source.split(anchor).length !== 2)
      throw Error("Missing or ambiguous motion site: " + before);
    source = source.replace(anchor, () => after.replaceAll("\n", eol));
  }
  // neutralStride238 windows are mutually exclusive. Keep top and grip
  // supplied by stock, including burst, fatigue, effort and puck carriage.
  const pace = "    const pace = far < 0.4 ? 0 : Math.min(top * p.effort, far * 1.9);";
  swap(
    pace,
    `    let labTurn = 0;
    if (this.phase === "play" && this.clock >= 0 && !p.goalie && !this.leaving.has(p)
        && p.down <= this.tick && Math.abs(x) <= 60 && Math.abs(y) <= 30
        && top > 0 && top <= 40 && grip > 0 && grip <= 40 && p.effort > 0 && p.effort <= 1) {
      const speed = Math.hypot(p.vx, p.vy), distance = Math.hypot(dx, dy), cap = top * p.effort;
      if (speed <= 40 && distance >= 0.4 && distance * 1.9 >= cap * 1.05) {
        const cross = Math.abs(p.vx * dy - p.vy * dx);
        if (speed === 0 || (p.vx * dx + p.vy * dy > 0 && cross <= 1e-10 * speed * distance)) {
          if (speed < 0.85 * cap) grip *= 1 + 0.1 * this.labDelta(p, "acceleration");
          else if (speed <= 1.05 * cap) top *= 1 + 0.05 * this.labDelta(p, "speed");
        } else if (speed >= 6 && cross >= 0.25 * speed * distance) {
          labTurn = this.labDelta(p, "agility");
        }
      }
    }
` + pace,
  );
  const clamp = "      max = grip * DT;";
  swap(
    clamp,
    clamp +
      `
    let trialX = 0, trialY = 0;
    if (labTurn) {
      const limit = grip * (1 + 0.1 * labTurn) * DT;
      const fraction = a > limit ? limit / a : 1;
      trialX = p.vx + ax * fraction;
      trialY = p.vy + ay * fraction;
    }`,
  );
  const advance = "    p.vx += ax;\n    p.vy += ay;";
  swap(
    advance,
    advance +
      `
    if (labTurn && (trialX !== p.vx || trialY !== p.vy)) {
      const trialSpeed = Math.hypot(trialX, trialY);
      if (trialSpeed > 0) {
        const ratio = Math.hypot(p.vx, p.vy) / trialSpeed;
        p.vx = trialX * ratio;
        p.vy = trialY * ratio;
      }
    }`,
  );
  // One load read per legal skater tick, leaving bench recovery unchanged.
  swap(
    "0.066 *",
    '0.066 * (this.clock >= 0 && !p.goalie ? 1 - 0.05 * this.labDelta(p, "endurance") : 1) *',
  );
  // One existing draw, one effective physical read per contestant, power once.
  // Proximity is a wall contact proxy, not a second hit selection.
  swap(
    `      const s = (p: Skater) =>
        (p.r("puck") + p.r("physical") + p.a("power") * 1.5) ** 2 *
        (this.teams[p.i].count > this.teams[1 - p.i].count ? 2.4 : 1);
      this.control(rng() * (s(a) + s(b)) < s(a) ? a : b);`,
    `      const drawWall = rng();
      const closeWall = wall && this.clock >= 0 && !a.goalie && !b.goalie && Math.hypot(a.x-b.x,a.y-b.y) <= 4;
      const s = (p: Skater) => {
        const physical = p.r("physical");
        const delta = closeWall ? this.labDelta(p, "strength") : 0;
        return (p.r("puck") + (delta ? Math.max(1, physical + 8 * delta) : physical) + p.a("power") * 1.5) ** 2 *
          (this.teams[p.i].count > this.teams[1 - p.i].count ? 2.4 : 1);
      };
      const firstWeight = s(a);
      this.control(drawWall * (firstWeight + s(b)) < firstWeight ? a : b);`,
  );
  // Recovery only after an imposed hit. At most one or two ticks;
  // do not alter hit odds, impulse, injury, energy or ability checks.
  swap(
    "p.down = this.tick + (big ? 14 : 7);",
    `const balance = this.phase === "play" && this.clock >= 0 && !p.goalie ? this.labDelta(p, "balance") : 0;
    p.down = this.tick + (big ? 14 : 7) - Math.sign(balance) * Math.round(Math.abs(balance) * (big ? 2 : 1));`,
  );
  return source;
}
