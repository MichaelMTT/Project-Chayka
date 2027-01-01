// Offline planning only. The live engine must never consume this inventory.
export const inventory = {
  vector: {
    skater: [
      "wristAccuracy",
      "wristPower",
      "snapAccuracy",
      "snapPower",
      "slapAccuracy",
      "slapPower",
      "shotVolume",
      "passing",
      "puckControl",
      "stickChecking",
      "interception",
      "blocking",
    ],
    goalie: ["reboundControl", "positioning", "puckHandling"],
  },
  deviation: { skater: ["speed", "acceleration", "agility", "endurance"] },
  observed: { skater: ["primaryDistribution", "faceoffs"], goalie: ["stopping", "lateralSpeed"] },
  blocked: {
    skater: [
      "offensiveAwareness",
      "gapControl",
      "netFront",
      "defensiveAwareness",
      "strength",
      "balance",
      "composure",
    ],
    goalie: [
      "outlet",
      "glove",
      "blocker",
      "lowCoverage",
      "tracking",
      "recovery",
      "endurance",
      "composure",
    ],
  },
  offIce: { skater: ["learning", "leadership"], goalie: ["learning", "leadership"] },
};
