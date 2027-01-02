// Offline goalie hooks for live 0.35. Save selection, xG and recorded shot outcomes remain stock.
export function patchGoalie(source) {
  let code = source;
  const swap = (site, replacement) => {
    const anchor = site.replaceAll("\r\n", "\n");
    if (code.split(anchor).length !== 2) throw Error("Ambiguous goalie site: " + anchor);
    code = code.replace(anchor, replacement.replaceAll("\r\n", "\n"));
  };
  swap(
    'rng() < 0.42 - (keeper!.r("goaltending") + keeper!.a("smother") * 1.3 - 75) * 0.006;',
    'rng() < 0.42 - (keeper!.r("goaltending") + keeper!.a("smother") * 1.3 - 75) * 0.006 - this.labDelta(keeper!, "reboundControl") * 0.055;',
  );
  swap(
    "private loose(vx: number, vy: number, cause: Cause) {",
    "private loose(vx: number, vy: number, cause: Cause) {\n    this.labSaveRebound = undefined;",
  );
  swap(
    "    this.puck.x = 85.5 * d;",
    "    this.puck.x = 85.5 * d;\n    this.labSaveRebound = { keeper: keeper!, until: this.tick + 20 };",
  );
  swap(
    "    this.maybeHurt(keeper!, 0.00035);",
    `    this.maybeHurt(keeper!, 0.00035);
    // Synthetic stance: goalie-relative positive lateral is glove side (left catch).
    // 'shoots' describes the player's stick and is not a recorded catching hand.
    const labSaveSide = (a.to.y - keeper!.y) * this.dir(keeper!.i);
    const labLow = a.rise < 1;
    const labHold = labLow && Math.abs(labSaveSide) < 1.25
      ? this.labDelta(keeper!, "lowCoverage") * 0.06
      : !labLow && labSaveSide >= 1.25 ? this.labDelta(keeper!, "glove") * 0.07 : 0;`,
  );
  swap(
    '(keeper!.r("goaltending") + keeper!.a("smother") * 1.3 - 75) * 0.003',
    '(keeper!.r("goaltending") + keeper!.a("smother") * 1.3 - 75) * 0.003 + labHold',
  );
  swap(
    "(a.from.y >= 0 ? 1 : -1) * (rng() < 0.7 ? 1 : -1) * (26 + rng() * 22),",
    '(a.from.y >= 0 ? 1 : -1) * (rng() < 0.7 ? 1 : -1) * (26 + rng() * 22 + (!labLow && labSaveSide <= -1.25 ? this.labDelta(keeper!, "blocker") * 6 : 0)),',
  );
  swap(
    "  private rebound = 0;",
    "  private rebound = 0;\n  private labSaveRebound?: { keeper: Skater; until: number };",
  );
  swap(
    "    const out = clamp(1.6 + dist * 0.05, 1.6, 5.2);",
    '    const out = clamp(1.6 + dist * 0.05 + this.labDelta(g, "positioning") * 0.5, 1.6, 5.2);',
  );
  swap(
    "if (rng() > (speed < 30 ? 0.12 : 0.03)) continue;",
    'if (rng() > (speed < 30 ? 0.12 : 0.03) * (1 + this.labDelta(t.goalie, "puckHandling") * 0.24)) continue;',
  );
  swap(
    "      if (near < 16 && x > -89)",
    `      const calmPressure = x > -89 && near >= 14 && near < 18 && this.period >= 3 &&
        (this.period > 3 || this.clock < 300 * TICKS) &&
        Math.abs(this.teams[0].score - this.teams[1].score) <= 1
          ? this.labDelta(t.goalie, "composure") * 1.8 : 0;
      if (near < 16 + calmPressure && x > -89)`,
  );
  swap(
    "      puck.vx = ((mate.x - puck.x) / g) * 34;\n      puck.vy = ((mate.y - puck.y) / g) * 34;",
    '      const outletSpeed = 34 + this.labDelta(t.goalie, "outlet") * 4;\n      puck.vx = ((mate.x - puck.x) / g) * outletSpeed;\n      puck.vy = ((mate.y - puck.y) / g) * outletSpeed;',
  );
  swap(
    "      if (!t.pulled) this.push(t.goalie, 13, 34);",
    `      if (!t.pulled) {
        const g = t.goalie;
        const shot = this.flight;
        const tracking =
          shot?.kind === "shot" && shot.by.i !== t.i && !shot.blocker
            ? this.labDelta(g, "tracking")
            : 0;
        const recovery =
          this.phase === "play" && this.labSaveRebound?.keeper === g &&
          this.tick < this.labSaveRebound.until && !this.holder && !this.flight &&
          length(g.tx - g.x, g.ty - g.y) >= 0.4
            ? this.labDelta(g, "recovery")
            : 0;
        const movingLaterally = Math.abs(g.ty - g.y) > 0.4;
        const lateral = movingLaterally ? this.labDelta(g, "lateralSpeed") : 0;
        const endurance = movingLaterally && this.phase === "play" && g.stat.toi > 1200
          ? this.labDelta(g, "endurance") * Math.min(1, (g.stat.toi - 1200) / 1800)
          : 0;
        this.push(g, 13, 34 + tracking * 4, lateral + endurance * 0.65, recovery);
      }`,
  );
  swap(
    "private push(p: Skater, top: number, grip: number)",
    "private push(p: Skater, top: number, grip: number, lateral = 0, recovery = 0)",
  );
  swap(
    "    const pace = far < 0.4 ? 0 : Math.min(top * p.effort, far * 1.9);",
    "    const pace = far < 0.4 ? 0 : Math.min(top * p.effort, far * 1.9) * (1 + recovery * 0.2);",
  );
  swap(
    "      ay = (dy / n) * pace - p.vy;",
    "      ay = (dy / n) * pace * (1 + lateral * 0.12) - p.vy;",
  );
  return code;
}
