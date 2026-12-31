// The career hashes and overtime example predate uncapped generation.
// Recreate the original tier rolls before the tested operation, keeping the
// stored hashes unchanged. Sorting a fourth tier before trimming would alter them.
module.exports = async function legacyAbilityInputs(league) {
  const { quality, clamp } = await import("../../src/renderer/sim/franchise/core.mts");
  const { trait } = await import("../../src/renderer/sim/franchise/form.mts");
  for (const p of Object.values(league.players)) {
    // These fixtures also predate versioned prospect faces. Restore the input,
    // leaving the complete post-operation career and original digests intact.
    delete p.prospectFace;
    if (p.abilities.length <= 3) continue;
    const mean = clamp(1.1 + (quality(p) - 77) * 0.11, 1, 2.7);
    const tiers = [23, 24, 25]
      .map((k) => clamp(Math.round(mean + (trait(p.id, k) - 0.5) * 1.9), 1, 3))
      .sort((a, b) => b - a);
    p.abilities = p.abilities.slice(0, 3).map((a, i) => ({ ...a, tier: tiers[i] }));
  }
};
