// Offline sensitivity probes for LiveMatch 0.35. Each input is a bounded [-1,1]
// deviation from stock, not a fitted rating. primaryDistribution stays evidence only.
export function patchSkater(source) {
  const swap = (from, to) => {
    if (source.split(from).length !== 2) throw Error("Check 0.35 skater site: " + from);
    source = source.replace(from, () => to);
  };
  // Family-specific offsets affect only the wide threshold and puck flight speed.
  // Preserve the original odds, average shooter xG and every other release type.
  const family = (suffix) =>
    ["Wrist", "Snap", "Slap"]
      .map(
        (name) => `type === "${name} shot" ? this.labDelta(p,"${name.toLowerCase()}${suffix}") : `,
      )
      .join("") + "0";
  swap(
    '(p.r("shooting") - 75) * 0.003',
    `(p.r("shooting") - 75 + 5 * (${family("Accuracy")})) * 0.003`,
  );
  swap(
    "const ticks = Math.max(1, Math.round((gap(from, to) / speed) * TICKS));",
    `const ticks = Math.max(1, Math.round((gap(from, to) / (speed + 3 * (${family("Power")}))) * TICKS));`,
  );
  swap(
    '(p.r("shooting") - 75) * 0.0025',
    '(p.r("shooting") - 75 + 5 * this.labDelta(p,"shotVolume")) * 0.0025',
  );
  swap(
    '(p.r("passing") + p.a("tape")) / 100',
    '(p.r("passing") + p.a("tape") + 5 * this.labDelta(p,"passing")) / 100',
  );
  swap(
    'q.r("defence") + q.a("block")',
    'q.r("defence") + 5 * this.labDelta(q,"blocking") + q.a("block")',
  );
  swap(
    'q.r("defence") + q.a("stick") - p.r("puck")',
    'q.r("defence") + q.a("stick") - p.r("puck") + 5 * (this.labDelta(q,"stickChecking") - this.labDelta(p,"puckControl"))',
  );
  swap(
    'q.r("defence") + q.a("stick") - 72',
    'q.r("defence") + q.a("stick") - 72 + 5 * this.labDelta(q,"interception")',
  );
  // Winner only. Leave taker selection and set-play quality alone.
  swap(
    'b.a("draws")) * 0.0055',
    'b.a("draws") + 5 * (this.labDelta(a,"faceoffs") - this.labDelta(b,"faceoffs"))) * 0.0055',
  );
  // In-zone receiver desirability, converting a disrupted pass to possession,
  // and choosing a stick challenge near the outer edge of reach.
  swap(
    "v += goalChance({ ...c, pressure: open < 5 ? 1 : 0 }) * (pp ? 8 : 5);",
    'v += goalChance({ ...c, pressure: open < 5 ? 1 : 0 }) * (pp ? 8 : 5) + 0.04 * this.labDelta(q,"offensiveAwareness");',
  );
  swap(
    "if (rng() < 0.17) {",
    'if (rng() < 0.17 + 0.015 * this.labDelta(q,"defensiveAwareness")) {',
  );
  swap(
    "if (rng() > 0.2) continue;",
    'if (rng() > 0.2 + (g > 3 ? 0.01 * this.labDelta(q,"gapControl") : 0)) continue;',
  );
  // Existing screen's chance to tip a point shot; accuracy under pressure.
  swap(
    "screen && rng() < 0.04 +",
    'screen && rng() < 0.04 + 0.005 * this.labDelta(screen,"netFront") +',
  );
  swap(
    "press * 0.09 -",
    'press * 0.09 - (press > 0 ? 0.01 * Math.min(1,press) * this.labDelta(p,"composure") : 0) -',
  );
  return source;
}
