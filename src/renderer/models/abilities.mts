/* Effects read from the X-Factor glossary inside NHL 27. Values are Specialist, All-Star, Elite. */
type Effect = [label: string, specialist: string, allStar: string, elite: string];
export const tiers = ["None", "Specialist", "All-Star", "Elite"];
const effects: Record<number, { about: string; rows: Effect[] }> = {
  0: { about: "Extra speed after reaching top speed.", rows: [["Speed", "+3% (0.5 s)", "+3% (1 s)", "+3% (2 s)"], ["Acceleration", "+3% (0.5 s)", "+5% (1 s)", "+8% (2 s)"]] },
  1: { about: "Sharper edge work in tight turns.", rows: [["Speed", "+3%", "+5%", "+10%"], ["Acceleration", "+10%", "+15%", "+25%"], ["Agility", "+15%", "+30%", "+50%"]] },
  2: { about: "Recovers energy at once when exhausted.", rows: [["Energy recovered", "+35%", "+50%", "+80%"]] },
  3: { about: "Heavy slap shots that create big rebounds.", rows: [["Slap shot power", "+3%", "+8%", "+15%"], ["Slap shot accuracy", "+5%", "+15%", "+25%"]] },
  4: { about: "Quicker wrist and snap shots that catch the goalie unready.", rows: [["Goalie reaction", "−5%", "−15%", "−50%"]] },
  5: { about: "Harder, more accurate one-timers.", rows: [["Shot power", "+3%", "+8%", "+15%"], ["Shot accuracy", "+5%", "+15%", "+25%"]] },
  6: { about: "Shots build extra pressure on every save.", rows: [["Pressure", "+5%", "+15%", "+25%"]] },
  7: { about: "Harder, more accurate backhand shots.", rows: [["Backhand power", "+20%", "+60%", "+100%"], ["Backhand accuracy", "+20%", "+60%", "+100%"]] },
  8: { about: "Pass receivers get a burst of acceleration.", rows: [["Acceleration", "+10% (1 s)", "+20% (2 s)", "+30% (3 s)"]] },
  9: { about: "Harder, more accurate passing.", rows: [["Pass power", "+10%", "+30%", "+50%"], ["Pass accuracy", "+10%", "+30%", "+50%"]] },
  11: { about: "A burst of speed after a successful deke.", rows: [["Speed", "+10% (0.33 s)", "+10% (1 s)", "+10% (1.67 s)"], ["Acceleration", "+10% (0.33 s)", "+10% (1 s)", "+10% (1.67 s)"], ["Toe drag speed", "+10%", "+50%", "+90%"]] },
  12: { about: "Protects the puck and drives the net.", rows: [["Strength", "+15%", "+35%", "+55%"], ["Balance", "+5%", "+15%", "+25%"], ["Shot accuracy", "+5%", "+15%", "+25%"], ["Shot power", "+5%", "+15%", "+25%"]] },
  13: { about: "Stronger reverse hits.", rows: [["Reverse hit power", "+20%", "+60%", "+100%"], ["Strength", "+10%", "+30%", "+55%"], ["Push check resistance", "+20%", "+60%", "+100%"]] },
  15: { about: "Screens the goalie and redirects pucks.", rows: [["Goalie reaction", "−15%", "−35%", "−75%"], ["Deflection accuracy", "+25%", "+65%", "+100%"]] },
  16: { about: "Faster faceoff wins.", rows: [["Faceoff pass power", "+10%", "+30%", "+50%"], ["Faceoff pass accuracy", "+10%", "+30%", "+50%"]] },
  17: { about: "Restores team energy after blocks, hits and shots.", rows: [["Team energy", "+2%", "+6%", "+10%"]] },
  18: { about: "Punishing shoulder checks.", rows: [["Body check power", "+20%", "+60%", "+100%"], ["Opponent stamina", "−5%", "−15%", "−25%"], ["Opponent speed", "−10% (1 s)", "−20% (3 s)", "−30% (5 s)"], ["Opponent acceleration", "−10% (1 s)", "−20% (3 s)", "−30% (5 s)"]] },
  19: { about: "Hits build pressure and speed.", rows: [["Pressure", "+5%", "+15%", "+25%"], ["Speed", "+15% (3 s)", "+15% (4 s)", "+15% (5 s)"], ["Acceleration", "+5% (3 s)", "+5% (4 s)", "+5% (5 s)"], ["Agility", "+5% (3 s)", "+5% (4 s)", "+5% (5 s)"]] },
  21: { about: "Punishing hip checks.", rows: [["Hip check power", "+20%", "+60%", "+100%"], ["Opponent stamina", "−5%", "−15%", "−25%"], ["Opponent speed", "−10% (1 s)", "−20% (3 s)", "−30% (5 s)"], ["Opponent acceleration", "−10% (1 s)", "−20% (3 s)", "−30% (5 s)"]] },
  22: { about: "Better poke checks and defensive stick.", rows: [["Poke accuracy", "+5%", "+15%", "+25%"], ["Poke check recovery", "+5%", "+15%", "+25%"], ["Stick speed", "+5%", "+15%", "+25%"]] },
  23: { about: "Blocks passing lanes and intercepts.", rows: [["Pickup ability", "+60%", "+60%", "+60%"], ["Reaction time", "+30%", "+50%", "+70%"]] },
  24: { about: "Wins puck battles with strength.", rows: [["Strength", "+20%", "+50%", "+90%"], ["Speed", "+10% (0.27 s)", "+20% (0.4 s)", "+30% (0.53 s)"], ["Acceleration", "+5% (0.27 s)", "+10% (0.4 s)", "+20% (0.53 s)"]] },
  25: { about: "Plays through hits and blocked shots.", rows: [["Less stamina drain", "+35%", "+75%", "+100%"], ["Get-up speed", "+20%", "+40%", "+60%"], ["Hit resistance", "+10%", "+30%", "+50%"]] },
  26: { about: "Faster, more accurate cross-crease saves.", rows: [["Speed", "+10%", "+15%", "+20%"], ["Save accuracy", "+10%", "+25%", "+75%"], ["Reaction time", "+10%", "+25%", "+75%"]] },
  27: { about: "Holds more shots and covers the puck faster.", rows: [["Controlled save ability", "+15%", "+35%", "+75%"], ["Cover speed", "+5%", "+15%", "+30%"]] },
  28: { about: "Improves with each save in a row.", rows: [["Save ability per save", "+2%", "+4%", "+6%"], ["Reaction time per save", "+2%", "+4%", "+6%"]] },
  29: { about: "Better reflex and consecutive saves.", rows: [["Save ability", "+10%", "+25%", "+75%"], ["Reaction time", "+10%", "+25%", "+75%"]] },
  30: { about: "Less fatigue, and big saves lift the team.", rows: [["Energy drain, shots", "−15%", "−35%", "−75%"], ["Energy drain, pressure", "−5%", "−15%", "−50%"], ["Energy recovery", "+2%", "+4%", "+6%"]] },
};
export function describeAbility(id: number, tier: number) {
  const known = effects[id];
  return known ? { about: known.about, rows: known.rows.map((r) => ({ label: r[0], value: r[tier] })) } : null;
}
