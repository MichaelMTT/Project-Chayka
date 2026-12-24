const test = require("node:test");
const assert = require("node:assert/strict");
const load = () => import("../../src/renderer/models/nhlClubs.mts");
const names = [
  "Boston Bruins", "Buffalo Sabres", "Detroit Red Wings", "Florida Panthers",
  "Montreal Canadiens", "Ottawa Senators", "Tampa Bay Lightning", "Toronto Maple Leafs",
  "Carolina Hurricanes", "Columbus Blue Jackets", "New Jersey Devils", "New York Islanders",
  "New York Rangers", "Philadelphia Flyers", "Pittsburgh Penguins", "Washington Capitals",
  "Chicago Blackhawks", "Colorado Avalanche", "Dallas Stars", "Minnesota Wild",
  "Nashville Predators", "St. Louis Blues", "Utah Mammoth", "Winnipeg Jets",
  "Anaheim Ducks", "Calgary Flames", "Edmonton Oilers", "Los Angeles Kings",
  "San Jose Sharks", "Seattle Kraken", "Vancouver Canucks", "Vegas Golden Knights",
];

test("every club has a unique identity and readable colors", async () => {
  const { clubNamed, contrast, accentFor } = await load();
  assert.equal(new Set(names.map((n) => clubNamed(n).abbreviation)).size, 32);
  for (const name of names) {
    const club = clubNamed(name);
    assert.ok(contrast(club.field, "#ffffff") >= 4.5, name + " panel text");
    assert.ok(contrast(accentFor(club), "#101419") >= 4.5, name + " accent text");
  }
});

test("similar club colors are separated and unknown clubs stay neutral", async () => {
  const { matchColors, nameParts } = await load();
  const blues = matchColors("Tampa Bay Lightning", "Toronto Maple Leafs");
  assert.notEqual(blues.away.field, "#00287a");
  assert.equal(matchColors("Ottawa Senators", "Toronto Maple Leafs").away.field, "#b81d2c");
  assert.equal(matchColors("Custom Club", undefined).home.field, "#2c353e");
  assert.deepEqual(nameParts("Vegas Golden Knights"), { place: "Vegas", nickname: "Golden Knights" });
});
